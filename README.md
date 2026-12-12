# AI Art Box Simulator

A browser version of the front of the AI Art Box: turn the three dials to change the prompt, flip the model switch to change which model drew the picture.

Live at https://ai-art-box-simulator.leo.gd

- `npm run dev` runs it locally.
- `scripts/sync-images.sh` copies the three image sets (Drive folders for DALL·E 3 and Nano Banana, `../ai-art-box-generator` for Nano Banana 3) into `public/images` as 1024x600 WebP. Re-run it after regenerating images.
- Frame dimensions in `src/Box.jsx` come from the Onshape part studio; cutout positions come from the laser file for the wood plate.
- Pushing to `main` deploys through the GitHub Action.
