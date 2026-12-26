# Air Draw

**Try it: https://keth14.github.io/air-draw/**

Paint with light in the air, using your hand and your camera.

- **Pinch** thumb and finger to draw. Both hands work. Pinch on a colour to switch brush.
- **Hold a wide open palm still** for about two seconds and the drawing bursts into sparks. Undo brings it back.
- **Drop your hands** and the drawing turns in 3D. Move closer to or away from the camera while drawing to add depth.
- Four brushes: neon, fire, stardust, rainbow.
- Record up to 60 seconds, or save a photo.
- No camera? Draw with a finger or mouse.

Everything runs on your device. No build step, no server.

## Run

It needs HTTPS or localhost for the camera. Host the folder on GitHub Pages, or run `python3 -m http.server` and open http://localhost:8000.

## Limits

Needs good light and a hand that is clearly visible. Video saves as MP4 where the browser supports it, otherwise WebM.

## Credits

[MediaPipe Hands](https://github.com/google-ai-edge/mediapipe) (Apache-2.0), Space Grotesk (OFL). App code: MIT.
