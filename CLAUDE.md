# Cutout Shorts studio

This repository turns a script plus its narration audio into a finished vertical animated Short (1080x1920 mp4).
Whenever the user hands over a script and narration file(s), or asks to make, revise or re-render a Short, use the
`cutout-shorts` skill (`.claude/skills/cutout-shorts/SKILL.md`) and follow it: intake, treatment (STOP 1),
storyboard with a rendered board and preview (STOP 2), final render.

- First thing in a fresh session: if `node_modules/` or `.setup.json` is missing, run `npm install && npm run setup`.
- One folder per Short: `videos/<slug>/`. The reference Short is `videos/why-nasa-floods-every-shuttle/`.
- The narration is final; never rewrite the script's words. Improve what is shown.
- Commit each Short's folder when it is done (renders in `out/` are ignored), and push when a remote exists.
