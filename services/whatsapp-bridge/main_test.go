package main

import (
	"context"
	"fmt"
	"testing"

	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
	"google.golang.org/protobuf/proto"
)

func TestNormalizeWebhooks(t *testing.T) {
	got := normalizeWebhooks([]string{
		" http://127.0.0.1:8788/api/integrations/a/webhook?token=x ",
		"http://127.0.0.1:8788/api/integrations/a/webhook?token=x",
		"ftp://example.test/hook",
		"",
		"https://example.test/hook",
	})
	if len(got) != 2 || got[0] != "http://127.0.0.1:8788/api/integrations/a/webhook?token=x" || got[1] != "https://example.test/hook" {
		t.Fatalf("unexpected webhooks: %#v", got)
	}
}

func TestExtractMessageTextAndMentions(t *testing.T) {
	msg := &waE2E.Message{
		ExtendedTextMessage: &waE2E.ExtendedTextMessage{
			Text: proto.String("olá @fulano"),
			ContextInfo: &waE2E.ContextInfo{
				MentionedJID: []string{"5500000000000@s.whatsapp.net"},
			},
		},
	}
	text, messageType, media, _, _, contextInfo := extractMessage(msg)
	if text != "olá @fulano" || messageType != "text" || media != nil {
		t.Fatalf("unexpected extraction: %q %q %v", text, messageType, media)
	}
	mentions := extractMentions(contextInfo)
	if len(mentions) != 1 || mentions[0] != "5500000000000@s.whatsapp.net" {
		t.Fatalf("unexpected mentions: %#v", mentions)
	}
}

func TestExtensionForMime(t *testing.T) {
	if extensionForMime("audio/ogg; codecs=opus", "bin") != "ogg" {
		t.Fatal("expected ogg")
	}
	if extensionForMime("image/jpeg", "bin") != "jpg" {
		t.Fatal("expected jpg")
	}
	if extensionForMime("application/octet-stream", "bin") != "bin" {
		t.Fatal("expected fallback")
	}
}

func TestKnownChatsListing(t *testing.T) {
	m := &manager{
		ctx:        context.Background(),
		dataDir:    t.TempDir(),
		groupNames: map[string]string{},
		knownChats: map[string]chatInfo{},
	}
	m.rememberChat("grupo-1@g.us", "Família", true)
	m.rememberChat("contato-1@s.whatsapp.net", "", false)
	chats := m.listChats(context.Background())
	if len(chats) != 2 {
		t.Fatalf("expected 2 chats, got %#v", chats)
	}
	if !chats[0].IsGroup || chats[0].Name != "Família" {
		t.Fatalf("expected group first with its name, got %#v", chats[0])
	}
	if chats[1].Name != "Contato sem nome" {
		t.Fatalf("expected unnamed contact fallback, got %#v", chats[1])
	}
}

func TestFirstPNJIDPrefersPhoneOverLID(t *testing.T) {
	alt, ok := firstPNJID(types.NewJID("230988273717357", types.HiddenUserServer), types.NewJID("5515000000000", types.DefaultUserServer))
	if !ok || alt.Server != types.DefaultUserServer || alt.User != "5515000000000" {
		t.Fatalf("expected phone JID from alternative, got %#v ok=%v", alt, ok)
	}
	lidOnly, ok := firstPNJID(types.NewJID("230988273717357", types.HiddenUserServer))
	if ok || !lidOnly.IsEmpty() {
		t.Fatalf("expected no phone JID, got %#v ok=%v", lidOnly, ok)
	}
}

func TestResolveMessageJIDsUsesPhoneAlt(t *testing.T) {
	m := &manager{ctx: context.Background(), knownChats: map[string]chatInfo{}}
	evt := &events.Message{Info: types.MessageInfo{
		Chat:      types.NewJID("230988273717357", types.HiddenUserServer),
		Sender:    types.NewJID("230988273717357", types.HiddenUserServer),
		SenderAlt: types.NewJID("5515000000000", types.DefaultUserServer),
		IsGroup:   false,
	}}
	chat, sender := resolveMessageJIDs(context.Background(), m, evt)
	if chat.Server != types.DefaultUserServer || chat.User != "5515000000000" {
		t.Fatalf("expected canonical phone chat JID, got %#v", chat)
	}
	if sender.Server != types.DefaultUserServer || sender.User != "5515000000000" {
		t.Fatalf("expected canonical phone sender JID, got %#v", sender)
	}
}

func TestRecentMessagesKeepsLastTwentyAndPersists(t *testing.T) {
	dir := t.TempDir()
	m := &manager{
		ctx:            context.Background(),
		dataDir:        dir,
		knownChats:     map[string]chatInfo{},
		messageHistory: map[string][]historyMessage{},
	}
	for i := 1; i <= 25; i++ {
		m.recordHistory("chat-1", historyMessage{
			MessageID:  fmt.Sprintf("m%d", i),
			SenderName: "Ana",
			Type:       "text",
			Text:       fmt.Sprintf("msg %d", i),
			Timestamp:  int64(i),
		})
	}
	// Duplicate message ids are ignored.
	m.recordHistory("chat-1", historyMessage{MessageID: "m25", SenderName: "Ana", Type: "text", Text: "duplicada"})

	got := m.recentMessages("chat-1")
	if len(got) != 20 {
		t.Fatalf("expected 20 recent messages, got %d", len(got))
	}
	if got[0].MessageID != "m6" || got[19].MessageID != "m25" || got[19].Text != "msg 25" {
		t.Fatalf("unexpected window: first=%#v last=%#v", got[0], got[19])
	}

	reloaded := &manager{
		ctx:            context.Background(),
		dataDir:        dir,
		knownChats:     map[string]chatInfo{},
		messageHistory: map[string][]historyMessage{},
	}
	reloaded.loadHistory()
	persisted := reloaded.recentMessages("chat-1")
	if len(persisted) != 20 || persisted[0].Text != "msg 6" || persisted[19].Text != "msg 25" {
		t.Fatalf("expected persisted history window, got %#v", persisted)
	}
}
