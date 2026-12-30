# POKKING Art Direction Specification (v1.0)

Visual Reference Cards:
- Art Direction Sheet: https://pokking.com/guides/art-direction.png
- DO Reference: https://pokking.com/guides/do.png
- DON'T Reference: https://pokking.com/guides/dont.png

## Strict Visual Rules
1. **Geometric Form:** Bold angular Bauhaus paper-cutout polygons (`<polygon>`, `<rect>`, crisp `<path>`). Prefer sharp straight edges and faceted silhouettes over organic brushwork.
2. **Sticker Outline:** Wrap outer anatomical silhouettes in a warm cream sticker stroke:
   - `stroke="#fff8eb"`
   - `stroke-width="3"` to `"4"`
   - `stroke-linejoin="miter"`
3. **Shading Technique:** Flat 2-tone cel shading using polygonal color blocks (e.g., `jacket` + `jacketShadow`).
4. **Forbidden Effects:**
   - **Gradients:** Forbidden.
   - **Soft drop shadows / Gaussian blur:** Forbidden.
   - **Cold pure `#ffffff`:** Avoid; use warm cream `#fff8eb` for outlines and highlights.
5. **Perspective & Camera Angle:** Pure flat 2D orthographic side-profile, facing **RIGHT (`+X`)**. Never draw 3/4 view or front-facing poses.
6. **Pixel Proportions (122px total standing height):**
   - Standing collider: `72px` wide x `122px` tall.
   - Expressive angular head (~`64px` visible), compact boxy torso (~`46px` visible), stubby boots (`30px` hip-to-ground, soles resting near `y = 32..36` in the `76x36` legs frame), and an extended reaching poke arm.
7. **Palette Discipline:** Pick 5-7 high-contrast flat hex colors per character and keep those exact hex values identical across every frame.
8. **Silhouette Identity:** Keep hair, hat, glasses, or signature silhouette geometry locked across all 8 frames so animations read as one cohesive puppet.
