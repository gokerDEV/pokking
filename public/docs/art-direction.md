# POKKING Art Direction Specification

Visual Reference Cards:
- Art Direction Sheet: https://pokking.com/guides/art-direction.png
- DO Reference: https://pokking.com/guides/do.png
- DON'T Reference: https://pokking.com/guides/dont.png

## Strict Visual Rules
1. **Geometric Form:** Bold angular Bauhaus paper-cutout polygons. Prefer sharp straight edges, faceted silhouettes, and iconic readable shapes over organic brushwork.
2. **Sticker Outline:** Wrap outer anatomical silhouettes in a warm cream sticker stroke `#fff8eb`, `stroke-width="3"` to `"4"`, `stroke-linejoin="miter"`.
3. **Shading Technique:** Flat 2-tone cel shading built from crisp polygon color blocks (e.g., `jacket` + `jacketShadow`).
4. **No Gradients / No Blur / No Cold White:**
   - **Gradients:** Forbidden.
   - **Soft drop shadows / Gaussian blur:** Forbidden.
   - **Cold pure `#ffffff`:** Avoid; use warm cream `#fff8eb` for outlines and highlights.
5. **Perspective & Camera Angle:** Pure flat 2D orthographic side-profile, facing **RIGHT (`+X`)**. Never draw 3/4 view or front-facing poses.
6. **Body Proportions:** Total standing height ~`122px`, width ~`72px`. Oversized expressive head (~`60%` visual focus), compact boxy torso (~`44%`), stubby graphic boots (~`28%`), and a strong reaching poke arm.
7. **Palette Discipline:** Pick 5-7 high-contrast flat colors per character (skin, hair, primary outfit, shadow outfit, pants, boots, gloves/accents) and keep those exact hex colors identical across every frame.
8. **Silhouette Identity:** Keep the character's hair, hat, glasses, or signature silhouette geometry consistent across all 8 frames so animations read as one cohesive puppet.
