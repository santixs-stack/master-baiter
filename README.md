# Master Baiter

[Play the game](https://santixs-stack.github.io/master-baiter/)

An original, single-player fly-fishing arcade game with an illustrated angler and ten fish to collect.

## Boss Chase

Tap a swimming fish to cast automatically. Catch two to bring out the boss. Tap to reel, and swipe in the direction shown when the fish runs. Catch Emberjaw, Glacier Fang, Thunderbelly and Sunscale across four stages. You have three lives per stage.

## Five Casts

1. Tap a ripple to aim. Larger shadows mean heavier fish. Tap the fly to change patterns.
2. Hold the cast button and release in the gold zone.
3. Wait for STRIKE! Tap Hook while the fish is biting.
4. Tap repeatedly to reel. Slow down near red. During a run, swipe left, right or up as shown. Two missed pulls lose the fish. Score bonus points for quick pulls and tap chains.
5. Land two fish in one round to attract a golden bass. Look for a crown over the gold ripple.

Use 1, 2 and 3 to aim with a keyboard, Space to cast, hook or reel, the arrow keys to pull, and Escape to pause. Records and sound preferences stay in the current browser.

## Run locally

Serve this directory with a static web server such as `python3 -m http.server 8000` and open http://localhost:8000. The game uses Canvas, WebGL, Web Audio, Pointer Events and local storage. There are no build steps or external libraries.

## Four waters

Each boss has its own lake, weather, music, swim pattern and sequence of pulls. The cast follows a jointed angler rig. The camera follows the hook and returns to the surface for the catch. Enable reduced motion on your device to limit camera movement and effects.

Collect three stars in each lake. Beat the boss for one star, keep all three lives for a second and counter every boss run for a third. The stage picker saves the highest score and most stars achieved in one run for each lake. Earlier catch logs still work.

## Version 7

The angler follows the fish and raises the rod for the landing. Fish bank, accelerate and glide between tail beats. The four lakes have their own underwater paintings and effects. The catch log links to the stage list.

The audio worker renders four original eight-bar scores and six effects. Both music layers run in sync so the percussion can fade up during a fight. The game can still run without a worker or WebGL. The renderer cuts pixel density and water detail after sustained slow frames.

## Version 8

Watch the gold marks on the distance bar. At a boss warning, stop tapping and follow the swipe arrows. Emberjaw has three single runs, Glacier Fang mixes dives with lateral runs, Thunderbelly has paired swipes and Sunscale finishes with a three-swipe combination. The saved trophy in Catch log shows the angler with that boss and the stars earned on the best scoring win since version 8. Older weight and stage records remain intact.

## Version 8.2

The tension bar awards full progress between 28% and 70%. This is 25% narrower than the original scoring range. The cast timing and snap threshold are unchanged.

The four instrumental themes were generated with Google Lyria in Gemini. Only the current lake's audio loads. The track loops with a short crossfade, dips for swipe cues and softens on pause. The synthesized score remains available if the browser cannot load or decode AAC.

| Lake | Track |
| --- | --- |
| Cinder Falls and Five Casts | Red Maple Cast |
| Frost Lake | Beneath Frozen Arches |
| Storm Hollow | Tighten the Drag |
| Sunrise Peak | Strike at the Azure Summit |

## Version 8.3

Every new catch adds an instant print to the Catch Log. The last 30 prints stay on this device, with local catch time, in-game water, weight and points. High-scoring boss trophies are saved separately. Regular fish appear against the water where they were caught. Old trophies without timestamps keep their original records.

Sound effects from [ElevenLabs](https://elevenlabs.io/sound-effects) include the cast, lure, reel, drag, strike, landing, snap and shutter. The original synthesized effects remain as fallbacks. The bundled Caveat font is licensed under the SIL Open Font License in Caveat-OFL.txt.