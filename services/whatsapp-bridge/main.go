package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/skip2/go-qrcode"
	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/store/sqlstore"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
	waLog "go.mau.fi/whatsmeow/util/log"

	_ "github.com/mattn/go-sqlite3"
)

const (
	defaultAddr  = "127.0.0.1:8790"
	maxMediaSize = 12 * 1024 * 1024
)

type storedConfig struct {
	Webhooks []string `json:"webhooks"`
}

type chatInfo struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	IsGroup    bool   `json:"isGroup"`
	LastSeenAt string `json:"lastSeenAt,omitempty"`
}

type storedChats struct {
	Chats []chatInfo `json:"chats"`
}

type historyMessage struct {
	MessageID  string `json:"messageId,omitempty"`
	SenderName string `json:"senderName"`
	FromMe     bool   `json:"fromMe"`
	Type       string `json:"type"`
	Text       string `json:"text"`
	Timestamp  int64  `json:"timestamp"`
}

type storedHistory struct {
	Histories map[string][]historyMessage `json:"histories"`
}

type bridgeStatus struct {
	OK        bool   `json:"ok"`
	Service   string `json:"service"`
	Connected bool   `json:"connected"`
	LoggedIn  bool   `json:"loggedIn"`
	JID       string `json:"jid,omitempty"`
	PushName  string `json:"pushName,omitempty"`
	QR        string `json:"qr,omitempty"`
	Error     string `json:"error,omitempty"`
	Webhooks  int    `json:"webhooks"`
}

type manager struct {
	mu             sync.RWMutex
	ctx            context.Context
	dataDir        string
	container      *sqlstore.Container
	client         *whatsmeow.Client
	webhooks       []string
	qrDataURL      string
	lastError      string
	groupNames     map[string]string
	knownChats     map[string]chatInfo
	messageHistory map[string][]historyMessage
}

func newManager(ctx context.Context, dataDir string) (*manager, error) {
	if err := os.MkdirAll(dataDir, 0o700); err != nil {
		return nil, fmt.Errorf("create data dir: %w", err)
	}
	dbPath := filepath.Join(dataDir, "whatsapp.db")
	container, err := sqlstore.New(ctx, "sqlite3", "file:"+dbPath+"?_foreign_keys=on&_busy_timeout=5000", waLog.Noop)
	if err != nil {
		return nil, fmt.Errorf("open sqlite store: %w", err)
	}
	m := &manager{
		ctx:            ctx,
		dataDir:        dataDir,
		container:      container,
		groupNames:     map[string]string{},
		knownChats:     map[string]chatInfo{},
		messageHistory: map[string][]historyMessage{},
	}
	m.loadConfig()
	m.loadChats()
	m.loadHistory()
	return m, nil
}

func (m *manager) loadConfig() {
	path := filepath.Join(m.dataDir, "config.json")
	data, err := os.ReadFile(path)
	if err != nil {
		if env := strings.TrimSpace(os.Getenv("WHATSAPP_BRIDGE_WEBHOOKS")); env != "" {
			for _, item := range strings.Split(env, ",") {
				if normalized := normalizeWebhook(item); normalized != "" {
					m.webhooks = append(m.webhooks, normalized)
				}
			}
		}
		return
	}
	var cfg storedConfig
	if err := json.Unmarshal(data, &cfg); err != nil {
		log.Printf("config.json inválido: %v", err)
		return
	}
	m.webhooks = normalizeWebhooks(cfg.Webhooks)
}

func (m *manager) saveConfig() error {
	m.mu.RLock()
	webhooks := append([]string(nil), m.webhooks...)
	m.mu.RUnlock()
	data, err := json.MarshalIndent(storedConfig{Webhooks: webhooks}, "", "  ")
	if err != nil {
		return err
	}
	path := filepath.Join(m.dataDir, "config.json")
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

func (m *manager) loadChats() {
	data, err := os.ReadFile(filepath.Join(m.dataDir, "chats.json"))
	if err != nil {
		return
	}
	var stored storedChats
	if err := json.Unmarshal(data, &stored); err != nil {
		log.Printf("chats.json inválido: %v", err)
		return
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, chat := range stored.Chats {
		if strings.TrimSpace(chat.ID) == "" {
			continue
		}
		m.knownChats[chat.ID] = chat
	}
}

func (m *manager) saveChats(snapshot map[string]chatInfo) error {
	items := make([]chatInfo, 0, len(snapshot))
	for _, chat := range snapshot {
		items = append(items, chat)
	}
	data, err := json.MarshalIndent(storedChats{Chats: items}, "", "  ")
	if err != nil {
		return err
	}
	path := filepath.Join(m.dataDir, "chats.json")
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

func (m *manager) loadHistory() {
	data, err := os.ReadFile(filepath.Join(m.dataDir, "history.json"))
	if err != nil {
		return
	}
	var stored storedHistory
	if err := json.Unmarshal(data, &stored); err != nil {
		log.Printf("history.json inválido: %v", err)
		return
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.messageHistory == nil {
		m.messageHistory = map[string][]historyMessage{}
	}
	for chatID, items := range stored.Histories {
		if strings.TrimSpace(chatID) == "" {
			continue
		}
		if len(items) > 20 {
			items = items[len(items)-20:]
		}
		m.messageHistory[chatID] = append([]historyMessage(nil), items...)
	}
}

func (m *manager) saveHistory(snapshot map[string][]historyMessage) error {
	data, err := json.MarshalIndent(storedHistory{Histories: snapshot}, "", "  ")
	if err != nil {
		return err
	}
	path := filepath.Join(m.dataDir, "history.json")
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

func (m *manager) recordHistory(chatID string, message historyMessage) {
	chatID = strings.TrimSpace(chatID)
	if chatID == "" {
		return
	}
	m.mu.Lock()
	if m.messageHistory == nil {
		m.messageHistory = map[string][]historyMessage{}
	}
	items := m.messageHistory[chatID]
	if message.MessageID != "" {
		for i := len(items) - 1; i >= 0; i-- {
			if items[i].MessageID == message.MessageID {
				m.mu.Unlock()
				return
			}
		}
	}
	items = append(items, message)
	if len(items) > 20 {
		items = items[len(items)-20:]
	}
	m.messageHistory[chatID] = append([]historyMessage(nil), items...)
	snapshot := make(map[string][]historyMessage, len(m.messageHistory))
	for key, value := range m.messageHistory {
		snapshot[key] = append([]historyMessage(nil), value...)
	}
	m.mu.Unlock()
	if err := m.saveHistory(snapshot); err != nil {
		log.Printf("Falha ao salvar history.json: %v", err)
	}
}

func (m *manager) recentMessages(chatID string) []historyMessage {
	m.mu.RLock()
	defer m.mu.RUnlock()
	items := m.messageHistory[chatID]
	if len(items) == 0 {
		return nil
	}
	out := append([]historyMessage(nil), items...)
	if len(out) > 20 {
		out = out[len(out)-20:]
	}
	return out
}

func (m *manager) rememberChat(chatID, name string, isGroup bool) {
	chatID = strings.TrimSpace(chatID)
	if chatID == "" {
		return
	}
	name = strings.TrimSpace(name)
	if name == "" || name == chatID {
		if isGroup {
			name = "Grupo sem nome"
		} else {
			name = "Contato sem nome"
		}
	}
	m.mu.Lock()
	previous, exists := m.knownChats[chatID]
	chat := chatInfo{
		ID:         chatID,
		Name:       name,
		IsGroup:    isGroup,
		LastSeenAt: time.Now().UTC().Format(time.RFC3339),
	}
	if exists && previous.Name == name && previous.IsGroup == isGroup {
		chat.LastSeenAt = previous.LastSeenAt
	}
	m.knownChats[chatID] = chat
	snapshot := make(map[string]chatInfo, len(m.knownChats))
	for key, value := range m.knownChats {
		snapshot[key] = value
	}
	m.mu.Unlock()
	if err := m.saveChats(snapshot); err != nil {
		log.Printf("Falha ao salvar chats.json: %v", err)
	}
}

func (m *manager) listChats(ctx context.Context) []chatInfo {
	result := map[string]chatInfo{}
	m.mu.RLock()
	client := m.client
	known := make([]chatInfo, 0, len(m.knownChats))
	for _, chat := range m.knownChats {
		known = append(known, chat)
	}
	m.mu.RUnlock()

	for _, chat := range known {
		canonical := m.canonicalKnownChatID(ctx, client, chat.ID)
		chat.ID = canonical
		mergeChatInfo(result, chat)
	}

	if client != nil && client.IsLoggedIn() {
		if groups, err := client.GetJoinedGroups(ctx); err != nil {
			log.Printf("Falha ao listar grupos: %v", err)
		} else {
			for _, group := range groups {
				if group == nil {
					continue
				}
				id := group.JID.String()
				name := strings.TrimSpace(group.Name)
				if name == "" {
					name = "Grupo sem nome"
				}
				mergeChatInfo(result, chatInfo{ID: id, Name: name, IsGroup: true})
				m.mu.Lock()
				m.groupNames[id] = name
				m.mu.Unlock()
			}
		}

		if client.Store != nil && client.Store.Contacts != nil {
			if contacts, err := client.Store.Contacts.GetAllContacts(ctx); err != nil {
				log.Printf("Falha ao listar contatos: %v", err)
			} else {
				for jid, contact := range contacts {
					if jid.Server != types.DefaultUserServer {
						continue
					}
					name := firstNonEmpty(contact.FullName, contact.PushName, contact.BusinessName, contact.FirstName)
					if name == "" {
						continue
					}
					id := jid.ToNonAD().String()
					if existing, ok := result[id]; ok && existing.IsGroup {
						continue
					}
					previous := result[id]
					result[id] = chatInfo{ID: id, Name: name, IsGroup: false, LastSeenAt: previous.LastSeenAt}
				}
			}
		}
	}

	items := make([]chatInfo, 0, len(result))
	for _, chat := range result {
		if strings.TrimSpace(chat.Name) == "" {
			if chat.IsGroup {
				chat.Name = "Grupo sem nome"
			} else {
				chat.Name = "Contato sem nome"
			}
		}
		items = append(items, chat)
	}
	sort.Slice(items, func(i, j int) bool {
		if items[i].IsGroup != items[j].IsGroup {
			return items[i].IsGroup
		}
		return strings.ToLower(items[i].Name) < strings.ToLower(items[j].Name)
	})
	return items
}

func mergeChatInfo(result map[string]chatInfo, chat chatInfo) {
	if existing, ok := result[chat.ID]; ok {
		if existing.LastSeenAt > chat.LastSeenAt {
			chat.LastSeenAt = existing.LastSeenAt
		}
		if (chat.Name == "" || chat.Name == "Contato sem nome" || chat.Name == "Grupo sem nome") && existing.Name != "" {
			chat.Name = existing.Name
		}
	}
	result[chat.ID] = chat
}

func normalizePNJID(jid types.JID) types.JID {
	normalized := jid.ToNonAD()
	switch normalized.Server {
	case types.LegacyUserServer, types.HostedServer:
		normalized.Server = types.DefaultUserServer
	}
	return normalized
}

func isPNJID(jid types.JID) bool {
	return jid.Server == types.DefaultUserServer || jid.Server == types.LegacyUserServer || jid.Server == types.HostedServer
}

func firstPNJID(candidates ...types.JID) (types.JID, bool) {
	for _, candidate := range candidates {
		if candidate.IsEmpty() {
			continue
		}
		if isPNJID(candidate) {
			return normalizePNJID(candidate), true
		}
	}
	return types.JID{}, false
}

func isLIDJID(jid types.JID) bool {
	return jid.Server == types.HiddenUserServer || jid.Server == types.HostedLIDServer
}

func normalizeLIDJID(jid types.JID) types.JID {
	normalized := jid.ToNonAD()
	if normalized.Server == types.HostedLIDServer {
		normalized.Server = types.HiddenUserServer
	}
	return normalized
}

func (m *manager) lidToPN(ctx context.Context, lid types.JID) types.JID {
	if !isLIDJID(lid) {
		if isPNJID(lid) {
			return normalizePNJID(lid)
		}
		return lid.ToNonAD()
	}
	m.mu.RLock()
	client := m.client
	m.mu.RUnlock()
	if client == nil || client.Store == nil || client.Store.LIDs == nil {
		return normalizeLIDJID(lid)
	}
	lid = normalizeLIDJID(lid)
	lookupCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	pn, err := client.Store.LIDs.GetPNForLID(lookupCtx, lid)
	if err != nil || pn.IsEmpty() {
		return lid
	}
	if isPNJID(pn) {
		return normalizePNJID(pn)
	}
	return pn.ToNonAD()
}

func (m *manager) canonicalKnownChatID(ctx context.Context, client *whatsmeow.Client, id string) string {
	if client == nil || !strings.Contains(id, "@") {
		return id
	}
	jid, err := types.ParseJID(id)
	if err != nil || jid.Server == types.GroupServer || !isLIDJID(jid) {
		if err == nil && isPNJID(jid) {
			return normalizePNJID(jid).String()
		}
		return id
	}
	resolved := m.lidToPN(ctx, jid)
	if resolved.String() != normalizeLIDJID(jid).String() {
		return resolved.String()
	}
	return id
}

func resolveMessageJIDs(ctx context.Context, m *manager, evt *events.Message) (types.JID, types.JID) {
	chat := evt.Info.Chat.ToNonAD()
	sender := evt.Info.Sender.ToNonAD()

	if evt.Info.IsGroup || chat.Server == types.GroupServer {
		if isPNJID(sender) {
			sender = normalizePNJID(sender)
		} else if pn, ok := firstPNJID(evt.Info.SenderAlt); ok {
			sender = pn
		} else if isLIDJID(sender) {
			sender = m.lidToPN(ctx, sender)
		}
		return chat, sender
	}

	if isPNJID(chat) {
		chat = normalizePNJID(chat)
	} else if pn, ok := firstPNJID(evt.Info.SenderAlt, evt.Info.RecipientAlt); ok {
		chat = pn
	} else if isLIDJID(chat) {
		chat = m.lidToPN(ctx, chat)
	}

	if isPNJID(sender) {
		sender = normalizePNJID(sender)
	} else if pn, ok := firstPNJID(evt.Info.SenderAlt); ok {
		sender = pn
	} else if isLIDJID(sender) {
		sender = m.lidToPN(ctx, sender)
	}

	return chat, sender
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if trimmed := strings.TrimSpace(value); trimmed != "" {
			return trimmed
		}
	}
	return ""
}

func normalizeWebhook(value string) string {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return ""
	}
	if !strings.HasPrefix(trimmed, "http://") && !strings.HasPrefix(trimmed, "https://") {
		return ""
	}
	return trimmed
}

func normalizeWebhooks(values []string) []string {
	result := make([]string, 0, len(values))
	seen := map[string]struct{}{}
	for _, value := range values {
		normalized := normalizeWebhook(value)
		if normalized == "" {
			continue
		}
		if _, ok := seen[normalized]; ok {
			continue
		}
		seen[normalized] = struct{}{}
		result = append(result, normalized)
	}
	return result
}

func (m *manager) setWebhooks(webhooks []string) error {
	m.mu.Lock()
	m.webhooks = normalizeWebhooks(webhooks)
	m.mu.Unlock()
	return m.saveConfig()
}

func (m *manager) startClient() error {
	device, err := m.container.GetFirstDevice(m.ctx)
	if err != nil {
		return fmt.Errorf("load whatsapp device: %w", err)
	}
	client := whatsmeow.NewClient(device, waLog.Stdout("whatsmeow", "WARN", false))
	client.EnableAutoReconnect = true
	client.AddEventHandler(m.handleEvent)

	m.mu.Lock()
	m.client = client
	m.qrDataURL = ""
	m.lastError = ""
	m.mu.Unlock()

	if device.ID == nil {
		qrChan, err := client.GetQRChannel(m.ctx)
		if err != nil {
			return fmt.Errorf("create qr channel: %w", err)
		}
		if err := client.Connect(); err != nil {
			m.setError(fmt.Errorf("connect for pairing: %w", err))
			return err
		}
		go m.consumeQR(qrChan, client)
		return nil
	}

	if err := client.Connect(); err != nil {
		m.setError(fmt.Errorf("connect: %w", err))
		return err
	}
	return nil
}

func (m *manager) consumeQR(qrChan <-chan whatsmeow.QRChannelItem, client *whatsmeow.Client) {
	for item := range qrChan {
		switch item.Event {
		case whatsmeow.QRChannelEventCode:
			m.setQR(item.Code)
		case whatsmeow.QRChannelSuccess.Event:
			m.clearQR()
			m.setError(nil)
			log.Printf("WhatsApp pareado com sucesso")
		case whatsmeow.QRChannelEventError:
			if item.Error != nil {
				m.setError(fmt.Errorf("pareamento: %w", item.Error))
				log.Printf("Erro no pareamento: %v", item.Error)
			}
		case whatsmeow.QRChannelTimeout.Event:
			m.clearQR()
			log.Printf("QR expirou; aguardando reconexão")
		case whatsmeow.QRChannelClientOutdated.Event:
			m.setError(errors.New("cliente WhatsApp desatualizado"))
		case whatsmeow.QRChannelScannedWithoutMultidevice.Event:
			m.setError(errors.New("ativação de dispositivos conectados necessária no celular"))
		default:
			log.Printf("Evento QR: %s", item.Event)
		}
	}
	m.clearQR()
	m.scheduleQRReconnect(client)
}

func (m *manager) scheduleQRReconnect(client *whatsmeow.Client) {
	if m.ctx.Err() != nil {
		return
	}
	m.mu.RLock()
	current := m.client == client
	m.mu.RUnlock()
	if !current {
		return
	}
	if client.Store != nil && client.Store.ID != nil {
		return
	}
	go func() {
		select {
		case <-time.After(3 * time.Second):
		case <-m.ctx.Done():
			return
		}
		m.mu.RLock()
		stillCurrent := m.client == client
		m.mu.RUnlock()
		if !stillCurrent || m.ctx.Err() != nil {
			return
		}
		client.Disconnect()
		if err := m.startClient(); err != nil {
			m.setError(fmt.Errorf("reconectar QR: %w", err))
			log.Printf("Falha ao gerar novo QR: %v", err)
		}
	}()
}

func (m *manager) setQR(code string) {
	png, err := qrcode.Encode(code, qrcode.Medium, 320)
	if err != nil {
		log.Printf("Falha ao gerar QR: %v", err)
		return
	}
	m.mu.Lock()
	m.qrDataURL = "data:image/png;base64," + base64.StdEncoding.EncodeToString(png)
	m.lastError = ""
	m.mu.Unlock()
}

func (m *manager) clearQR() {
	m.mu.Lock()
	m.qrDataURL = ""
	m.mu.Unlock()
}

func (m *manager) setError(err error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if err == nil {
		m.lastError = ""
		return
	}
	m.lastError = err.Error()
}

func (m *manager) status() bridgeStatus {
	m.mu.RLock()
	defer m.mu.RUnlock()
	connected := false
	loggedIn := false
	jid := ""
	pushName := ""
	if m.client != nil {
		connected = m.client.IsConnected()
		loggedIn = m.client.IsLoggedIn()
		if m.client.Store != nil {
			pushName = m.client.Store.PushName
			if m.client.Store.ID != nil {
				jid = m.client.Store.ID.String()
			}
		}
	}
	return bridgeStatus{
		OK:        true,
		Service:   "airi-whatsapp-bridge",
		Connected: connected,
		LoggedIn:  loggedIn,
		JID:       jid,
		PushName:  pushName,
		QR:        m.qrDataURL,
		Error:     m.lastError,
		Webhooks:  len(m.webhooks),
	}
}

func (m *manager) handleEvent(raw any) {
	switch evt := raw.(type) {
	case *events.Message:
		if evt.Info.Chat.Server == types.BroadcastServer || evt.Info.Chat.Server == types.NewsletterServer {
			return
		}
		if evt.Info.IsFromMe {
			go m.handleOwnMessage(evt)
			return
		}
		go m.handleMessage(evt)
	case *events.Connected:
		m.clearQR()
		m.setError(nil)
		log.Printf("WhatsApp conectado")
	case *events.Disconnected:
		log.Printf("WhatsApp desconectado; o cliente tentará reconectar")
	case *events.PairSuccess:
		m.clearQR()
		m.setError(nil)
	case *events.PairError:
		if evt.Error != nil {
			m.setError(evt.Error)
		}
	case *events.LoggedOut:
		m.clearQR()
		m.setError(errors.New("sessão do WhatsApp desconectada; reconecte no módulo WhatsApp"))
		log.Printf("WhatsApp desconectado pelo celular: %v", evt)
	case *events.StreamReplaced:
		m.setError(errors.New("outra instância conectada com a mesma sessão do WhatsApp"))
	}
}

type outgoingPayload struct {
	Event          string           `json:"event"`
	Source         string           `json:"source"`
	ChatID         string           `json:"chatId"`
	ChatName       string           `json:"chatName"`
	IsGroup        bool             `json:"isGroup"`
	SenderID       string           `json:"senderId"`
	SenderName     string           `json:"senderName"`
	MessageID      string           `json:"messageId"`
	Type           string           `json:"type"`
	Text           string           `json:"text,omitempty"`
	MediaBase64    string           `json:"mediaBase64,omitempty"`
	MediaMime      string           `json:"mediaMimeType,omitempty"`
	FileName       string           `json:"fileName,omitempty"`
	Mentions       []string         `json:"mentions,omitempty"`
	OwnerName      string           `json:"ownerName,omitempty"`
	FromMe         bool             `json:"fromMe"`
	Timestamp      int64            `json:"timestamp"`
	MediaError     string           `json:"mediaError,omitempty"`
	RecentMessages []historyMessage `json:"recentMessages,omitempty"`
}

func (m *manager) handleMessage(evt *events.Message) {
	ctx, cancel := context.WithTimeout(m.ctx, 60*time.Second)
	defer cancel()

	text, messageType, media, mime, fileName, contextInfo := extractMessage(evt.Message)
	mentions := extractMentions(contextInfo)

	chatJID, senderJID := resolveMessageJIDs(ctx, m, evt)
	payload := outgoingPayload{
		Event:      "message",
		Source:     "whatsmeow",
		ChatID:     chatJID.String(),
		IsGroup:    evt.Info.IsGroup,
		SenderID:   senderJID.String(),
		SenderName: evt.Info.PushName,
		MessageID:  string(evt.Info.ID),
		Type:       messageType,
		Text:       strings.TrimSpace(text),
		MediaMime:  mime,
		FileName:   fileName,
		Mentions:   mentions,
		FromMe:     false,
		Timestamp:  evt.Info.Timestamp.Unix(),
	}
	if payload.SenderName == "" {
		payload.SenderName = "Remetente"
	}
	payload.ChatName = m.chatName(ctx, evt, chatJID, senderJID)
	payload.IsGroup = evt.Info.IsGroup || chatJID.Server == types.GroupServer
	payload.OwnerName = m.ownerPushName()
	m.rememberChat(payload.ChatID, payload.ChatName, payload.IsGroup)
	m.recordHistory(payload.ChatID, historyMessage{
		MessageID:  payload.MessageID,
		SenderName: payload.SenderName,
		FromMe:     false,
		Type:       payload.Type,
		Text:       payload.Text,
		Timestamp:  payload.Timestamp,
	})
	payload.RecentMessages = m.recentMessages(payload.ChatID)

	if media != nil && (messageType == "audio" || messageType == "image" || messageType == "document") {
		mediaCtx, mediaCancel := context.WithTimeout(ctx, 45*time.Second)
		data, err := m.client.Download(mediaCtx, media)
		mediaCancel()
		if err != nil {
			payload.MediaError = err.Error()
			log.Printf("Falha ao baixar mídia de %s: %v", payload.MessageID, err)
		} else if len(data) > maxMediaSize {
			payload.MediaError = fmt.Sprintf("mídia grande demais (%d bytes)", len(data))
		} else {
			payload.MediaBase64 = base64.StdEncoding.EncodeToString(data)
		}
	}

	webhooks := m.snapshotWebhooks()
	if len(webhooks) == 0 {
		log.Printf("Mensagem recebida de %s em %s, mas nenhum webhook do AIRI está configurado", payload.SenderName, payload.ChatName)
		return
	}
	body, err := json.Marshal(payload)
	if err != nil {
		log.Printf("Falha ao serializar payload: %v", err)
		return
	}
	client := &http.Client{Timeout: 20 * time.Second}
	for _, target := range webhooks {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, target, strings.NewReader(string(body)))
		if err != nil {
			log.Printf("Webhook inválido %s: %v", target, err)
			continue
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("User-Agent", "airi-whatsapp-bridge/0.1")
		resp, err := client.Do(req)
		if err != nil {
			log.Printf("Falha ao enviar webhook %s: %v", target, err)
			continue
		}
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
		_ = resp.Body.Close()
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			log.Printf("Webhook %s respondeu HTTP %d", target, resp.StatusCode)
		}
	}
}

func (m *manager) ownerPushName() string {
	m.mu.RLock()
	client := m.client
	m.mu.RUnlock()
	if client != nil && client.Store != nil {
		if name := strings.TrimSpace(client.Store.PushName); name != "" {
			return name
		}
	}
	return "Dono"
}

func (m *manager) handleOwnMessage(evt *events.Message) {
	ctx, cancel := context.WithTimeout(m.ctx, 15*time.Second)
	defer cancel()
	text, messageType, _, _, _, _ := extractMessage(evt.Message)
	chatJID, _ := resolveMessageJIDs(ctx, m, evt)
	chatID := chatJID.String()
	if chatID == "" || chatID == "unknown" {
		return
	}
	m.recordHistory(chatID, historyMessage{
		MessageID:  string(evt.Info.ID),
		SenderName: m.ownerPushName(),
		FromMe:     true,
		Type:       messageType,
		Text:       strings.TrimSpace(text),
		Timestamp:  evt.Info.Timestamp.Unix(),
	})
}

func (m *manager) snapshotWebhooks() []string {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return append([]string(nil), m.webhooks...)
}

func (m *manager) contactName(ctx context.Context, jid types.JID) string {
	m.mu.RLock()
	client := m.client
	m.mu.RUnlock()
	if client == nil || client.Store == nil || client.Store.Contacts == nil || jid.IsEmpty() {
		return ""
	}
	lookupCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	contact, err := client.Store.Contacts.GetContact(lookupCtx, jid)
	if err != nil {
		return ""
	}
	return firstNonEmpty(contact.FullName, contact.PushName, contact.BusinessName, contact.FirstName)
}

func (m *manager) chatName(ctx context.Context, evt *events.Message, chatJID types.JID, senderJID types.JID) string {
	if !evt.Info.IsGroup && chatJID.Server != types.GroupServer {
		if name := m.contactName(ctx, chatJID); name != "" {
			return name
		}
		if name := m.contactName(ctx, senderJID); name != "" {
			return name
		}
		if name := strings.TrimSpace(evt.Info.PushName); name != "" {
			return name
		}
		return "Contato sem nome"
	}
	chatID := chatJID.String()
	m.mu.RLock()
	cached := m.groupNames[chatID]
	m.mu.RUnlock()
	if cached != "" {
		return cached
	}
	groupCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	info, err := m.client.GetGroupInfo(groupCtx, chatJID)
	if err != nil {
		log.Printf("Falha ao obter nome do grupo: %v", err)
		return "Grupo sem nome"
	}
	name := strings.TrimSpace(info.Name)
	if name == "" {
		name = "Grupo sem nome"
	}
	m.mu.Lock()
	m.groupNames[chatID] = name
	m.mu.Unlock()
	return name
}

type downloadableMedia interface {
	GetDirectPath() string
	GetMediaKey() []byte
	GetFileSHA256() []byte
	GetFileEncSHA256() []byte
}

func extractMessage(msg *waE2E.Message) (text string, messageType string, media whatsmeow.DownloadableMessage, mime string, fileName string, contextInfo *waE2E.ContextInfo) {
	if msg == nil {
		return "", "text", nil, "", "", nil
	}
	if ext := msg.GetExtendedTextMessage(); ext != nil {
		return ext.GetText(), "text", nil, "", "", ext.GetContextInfo()
	}
	if conversation := msg.GetConversation(); conversation != "" {
		return conversation, "text", nil, "", "", nil
	}
	if img := msg.GetImageMessage(); img != nil {
		return img.GetCaption(), "image", img, img.GetMimetype(), "image." + extensionForMime(img.GetMimetype(), "jpg"), img.GetContextInfo()
	}
	if audio := msg.GetAudioMessage(); audio != nil {
		return audio.GetCaption(), "audio", audio, audio.GetMimetype(), "audio." + extensionForMime(audio.GetMimetype(), "ogg"), audio.GetContextInfo()
	}
	if doc := msg.GetDocumentMessage(); doc != nil {
		return doc.GetCaption(), "document", doc, doc.GetMimetype(), doc.GetFileName(), doc.GetContextInfo()
	}
	if video := msg.GetVideoMessage(); video != nil {
		return video.GetCaption(), "video", nil, video.GetMimetype(), "video.mp4", video.GetContextInfo()
	}
	if sticker := msg.GetStickerMessage(); sticker != nil {
		return "", "image", sticker, sticker.GetMimetype(), "sticker.webp", sticker.GetContextInfo()
	}
	return "", "text", nil, "", "", nil
}

func extensionForMime(mime string, fallback string) string {
	lower := strings.ToLower(mime)
	switch {
	case strings.Contains(lower, "ogg"), strings.Contains(lower, "opus"):
		return "ogg"
	case strings.Contains(lower, "mpeg"), strings.Contains(lower, "mp3"):
		return "mp3"
	case strings.Contains(lower, "mp4"), strings.Contains(lower, "m4a"):
		return "m4a"
	case strings.Contains(lower, "wav"):
		return "wav"
	case strings.Contains(lower, "jpeg"):
		return "jpg"
	case strings.Contains(lower, "png"):
		return "png"
	case strings.Contains(lower, "webp"):
		return "webp"
	case strings.Contains(lower, "pdf"):
		return "pdf"
	default:
		return fallback
	}
}

func extractMentions(info *waE2E.ContextInfo) []string {
	if info == nil {
		return nil
	}
	mentioned := info.GetMentionedJID()
	if len(mentioned) == 0 {
		return nil
	}
	return append([]string(nil), mentioned...)
}

func (m *manager) reset(ctx context.Context) error {
	m.mu.Lock()
	old := m.client
	m.client = nil
	m.qrDataURL = ""
	m.lastError = ""
	m.mu.Unlock()
	if old != nil {
		_ = old.Logout(ctx)
		old.Disconnect()
		if old.Store != nil {
			_ = old.Store.Delete(ctx)
		}
	}
	return m.startClient()
}

func (m *manager) close() {
	m.mu.Lock()
	client := m.client
	m.client = nil
	m.mu.Unlock()
	if client != nil {
		client.Disconnect()
	}
	if m.container != nil {
		_ = m.container.Close()
	}
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	addr := strings.TrimSpace(os.Getenv("WHATSAPP_BRIDGE_ADDR"))
	if addr == "" {
		addr = defaultAddr
	}
	dataDir := strings.TrimSpace(os.Getenv("WHATSAPP_BRIDGE_DATA_DIR"))
	if dataDir == "" {
		home, err := os.UserHomeDir()
		if err != nil {
			log.Fatalf("determine home dir: %v", err)
		}
		dataDir = filepath.Join(home, ".local", "share", "airi-local", "whatsapp-bridge", "data")
	}

	m, err := newManager(ctx, dataDir)
	if err != nil {
		log.Fatalf("init WhatsApp bridge: %v", err)
	}
	defer m.close()

	if err := m.startClient(); err != nil {
		log.Printf("Aviso ao conectar WhatsApp: %v", err)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		status := m.status()
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":        true,
			"service":   status.Service,
			"connected": status.Connected,
			"loggedIn":  status.LoggedIn,
			"jid":       status.JID,
		})
	})
	mux.HandleFunc("/status", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"ok": false, "error": "use GET"})
			return
		}
		writeJSON(w, http.StatusOK, m.status())
	})
	mux.HandleFunc("/chats", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"ok": false, "error": "use GET"})
			return
		}
		listCtx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "chats": m.listChats(listCtx)})
	})
	mux.HandleFunc("/config", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"ok": false, "error": "use POST"})
			return
		}
		var cfg storedConfig
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&cfg); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "JSON inválido"})
			return
		}
		if err := m.setWebhooks(cfg.Webhooks); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "webhooks": len(m.snapshotWebhooks())})
	})
	mux.HandleFunc("/logout", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"ok": false, "error": "use POST"})
			return
		}
		logoutCtx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		if err := m.reset(logoutCtx); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
	})

	server := &http.Server{Addr: addr, Handler: withCORS(mux), ReadHeaderTimeout: 10 * time.Second}
	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = server.Shutdown(shutdownCtx)
	}()
	log.Printf("AIRI WhatsApp bridge ouvindo em http://%s (dados em %s)", addr, dataDir)
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("http server: %v", err)
	}
}
