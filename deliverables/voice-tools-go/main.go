package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	edgetts "github.com/andresayac/edge-tts-go"
)

type Scene struct {
	ID          int     `json:"id"`
	Title       string  `json:"title"`
	Text        string  `json:"text"`
	StartSecond float64 `json:"startSecond"`
}

func main() {
	base := filepath.Join("..", "voiceover")
	script, err := os.ReadFile(filepath.Join("..", "BANGLA_NARRATION_SCRIPT.md"))
	if err != nil { fatal(err) }
	parts := strings.Split(strings.ReplaceAll(string(script), "\r\n", "\n"), "\n## ")
	if len(parts) != 10 { fatal(fmt.Errorf("expected 9 narration scenes, found %d", len(parts)-1)) }

	client := edgetts.New(
		edgetts.WithWSSURL("wss://api.msedgeservices.com/tts/cognitiveservices/websocket/v1"),
		edgetts.WithSecMSGECVersion("1-158.0.8127.108"),
		edgetts.WithTimeout(35*time.Second),
	)
	manifest := struct {
		Voice string `json:"voice"`
		File string `json:"file"`
		DurationSecond float64 `json:"durationSecond"`
		Scenes []Scene `json:"scenes"`
	}{Voice: "bn-BD-NabanitaNeural", File: "narration.mp3"}
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Minute)
	defer cancel()
	texts := make([]string, 0, len(parts)-1)
	for _, part := range parts[1:] {
		title, text, ok := strings.Cut(part, "\n\n")
		if !ok { fatal(fmt.Errorf("invalid narration section %d", len(texts))) }
		texts = append(texts, strings.TrimSpace(text))
		manifest.Scenes = append(manifest.Scenes, Scene{ID: len(texts)-1, Title: strings.TrimSpace(title), Text: strings.TrimSpace(text)})
	}
	fullText := strings.Join(texts, "\n\n")
	result, err := client.Generate(ctx, fullText, manifest.Voice, edgetts.WithRate("-3%"))
	if err != nil { fatal(fmt.Errorf("voice-over synthesis: %w", err)) }
	if err := os.WriteFile(filepath.Join(base, manifest.File), result.Audio, 0644); err != nil { fatal(err) }
	manifest.DurationSecond = result.Duration.Seconds()
	if manifest.DurationSecond <= 0 { manifest.DurationSecond = float64(len(result.Audio)) * 8 / 48000 }
	totalWords := 0
	for _, text := range texts { totalWords += len(strings.Fields(text)) }
	consumedWords := 0
	for i := range manifest.Scenes {
		manifest.Scenes[i].StartSecond = manifest.DurationSecond * float64(consumedWords) / float64(totalWords)
		consumedWords += len(strings.Fields(texts[i]))
	}
	fmt.Printf("narration.mp3: %d bytes, ~%.1fs\n", len(result.Audio), manifest.DurationSecond)
	encoded, err := json.MarshalIndent(manifest, "", "  ")
	if err != nil { fatal(err) }
	if err := os.WriteFile(filepath.Join(base, "manifest.json"), encoded, 0644); err != nil { fatal(err) }
	fmt.Println("Generated all nine Nabanita Bengali female narration scenes.")
}

func fatal(err error) { fmt.Fprintln(os.Stderr, err); os.Exit(1) }
