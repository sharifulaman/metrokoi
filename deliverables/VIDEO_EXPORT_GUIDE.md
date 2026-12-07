# Metro Koi — animated user guide

**Rendered video:** `metro-koi-user-guide-bn-female.webm`  
**Format:** 16:9 WebM, 1280×720  
**Voice:** Microsoft Edge TTS `bn-BD-NabanitaNeural` (Bangladesh Bengali female). The voice was generated from the approved narration script.

The video includes a soft, original upbeat synthesized music bed mixed quietly under the narration. The video walks a first-time rider through the app: why use it, how to read LIVE versus ESTIMATED, find a station and service day, plan a trip, use gate directions, choose whether to share location, scan a supported NFC card, and set language/theme/nearby-station alerts. The card screen uses a clearly marked design sample. The narration also explains that the app is unofficial, live tracking needs participating riders and a configured backend, gate data needs field checks, and NFC is read-only.

Files:

- `metro-koi-user-guide-bn-female.webm` — final rendered video.
- `BANGLA_NARRATION_SCRIPT.md` — exact Bangla narration.
- `voiceover/narration.mp3` — generated female Bangla narration.
- `voiceover/manifest.json` — scene captions and timing.
- `video-renderer.html`, `render-server.mjs`, `voice-tools-go/main.go` — local render pipeline.
- `card-ui-source/Wallet.dc.html` — wallet design reference from the provided ZIP.

The Bengali voice was synthesized with Microsoft's Nabanita neural voice, listed as female for Bangladesh Bengali in the current voice catalogue. See [the voice listing](https://github.com/bytectlgo/edge-tts/blob/main/voice-list.md#bengali-bangladesh) and [the Edge TTS client documentation](https://pkg.go.dev/github.com/andresayac/edge-tts-go).
