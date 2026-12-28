package main

import (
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
