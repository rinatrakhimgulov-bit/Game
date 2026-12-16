# NEO U1 animation notifies

In U1 open **Character Studio → События анимации**. Load a self-contained animated GLB, choose a clip, scrub to the intended point and add a marker. Change speed or loop the animation to check the timing. The runtime journal shows exactly which cues played; scrubbing does not fire them. The original GLB is never edited.

Export or re-open a JSON sidecar. Schema `neo.animation-notifies/1` identifies the original GLB by SHA-256 and ties each list to a unique clip name and duration. Markers support step, sound, effect, contact or custom tags, with a label. Clip endpoints are in the half-open interval [0, duration). A loop restart may fire its zero-time markers; backward seeks fire no markers.

The reusable `animationNotifies` API in built `authoring.js` validates sheets and collects cues for forward absolute time windows. A consumer passes validated, ordered events and resets its clock intentionally on seek; the editor does not bind markers to actual sound effects, particles, game combat events, or mutate the game. This tool is not animation retargeting or a montage/sequence mixer.

## Production sources

- [Tag Games](https://www.tag-games.com/mortal-kombat-x), a mobile co-development partner, identifies the original Mortal Kombat X mobile build as Unreal Engine 3.
- [Dan Heit](https://danheitportfolio.com/mkmobile), a developer on the mobile title, describes working on its later UE3-to-UE4 port. This does not identify a precise engine patch or prove use of UE4.27 in production.
- [A mobile implementation engineer's production account](https://melon.zone/projects_prof/mortal-kombat-x-mobile/) describes importing mocap and aligning sound/effects with the clip. This is a workflow reference, not a claim that the original product shipped with the UE4 notify implementation.
- [Epic UE4.27 Animation Notifications](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-notifications-notifies?application_version=4.27) is the authoring reference. NEO's implementation is independent and uses the existing Three.js animation mixer; no Unreal or Mortal Kombat assets or code included.

The check workflow exercises time boundaries and loops on CPU, and opens the actual built menu in Chromium to validate rendered pose changes, markers, reload and mismatched-source rejection. The fixture is a neutral moving cuboid, not a project character.
