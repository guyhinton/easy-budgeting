# Share images

Sources for the share pictures in site/. Rendered with Playwright (Chromium) at 1x:

- og.html -> site/og-image.png (1200x630, link preview)
- poster.html -> site/share/easy-budgeting-poster.png (1080x1350), easy-budgeting-story.png (1080x1920, add class "story" to body), easy-budgeting-poster-a4.pdf (794x1123 page)

poster.html sizes everything from CSS variables --w, --h and --u (= width / 1080 px). Replace the <div class="qr">QR</div> placeholder with an SVG QR code for https://easybudgeting.com.au (npm package qrcode, margin 0, colour #2A1A1B).
