package main

import (
	"context"
	"testing"

	"go.mau.fi/whatsmeow/proto/waE2E"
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
