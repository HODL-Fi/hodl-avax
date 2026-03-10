# UGC Text Rendering - Current Implementation & Alternatives

## Current Implementation

**What's Used:**
- **SVG `<text>` elements** with embedded base64 fonts
- **Sharp** for compositing SVG overlays onto background images
- **Clash Display** font family (when available) with system font fallback

**How It Works:**
1. Font files are loaded from `public/ugc/fonts/` or `fonts/` directory
2. Font is converted to base64 and embedded in SVG `<style>` tag
3. SVG text elements render the username and copy text
4. Sharp composites the SVG overlay + QR code onto the background image

**Current Issues Fixed:**
- ✅ Font files were `.otf` but code only looked for `.ttf` → Now supports both formats
- ✅ Font loading only checked `/ugc/fonts/` → Now also checks `/fonts/` directory
- ✅ Base URL detection might fail in production → Improved with fallbacks

## Text Rendering Alternatives

### 1. **Sharp Text Rendering (Recommended for Better Control)**
   - **Pros:**
     - Direct text rendering without SVG intermediate step
     - Better font loading and caching
     - More precise text positioning
     - Better performance (no SVG parsing)
   - **Cons:**
     - Requires font files to be available server-side
     - More complex text layout calculations
   - **Implementation:**
     ```typescript
     import sharp from 'sharp';
     
     // Load font file
     const fontBuffer = await fs.readFile('fonts/ClashDisplay-Bold.otf');
     
     // Render text directly
     const textSvg = `
       <svg width="${width}" height="${height}">
         <text x="50%" y="50%" 
               font-family="Clash Display" 
               font-size="48" 
               text-anchor="middle"
               dominant-baseline="middle"
               fill="#0A0244">
           ${text}
         </text>
       </svg>
     `;
     
     const textImage = await sharp(Buffer.from(textSvg))
       .composite([{ input: fontBuffer }])
       .png()
       .toBuffer();
     ```

### 2. **Canvas API (Node.js)**
   - **Pros:**
     - Full control over text rendering
     - Supports advanced text effects (shadows, gradients, etc.)
     - Can measure text dimensions accurately
   - **Cons:**
     - Requires `node-canvas` package
     - More complex setup
     - Larger bundle size
   - **Implementation:**
     ```typescript
     import { createCanvas, loadImage, registerFont } from 'canvas';
     
     registerFont('fonts/ClashDisplay-Bold.otf', { family: 'Clash Display' });
     
     const canvas = createCanvas(width, height);
     const ctx = canvas.getContext('2d');
     ctx.font = 'bold 48px "Clash Display"';
     ctx.fillStyle = '#0A0244';
     ctx.textAlign = 'center';
     ctx.fillText(text, width / 2, height / 2);
     ```

### 3. **HTML Canvas (Client-Side)**
   - **Pros:**
     - Can render on client-side for preview
     - Good for interactive text editing
   - **Cons:**
     - Not suitable for server-side rendering
     - Requires sending to server for final image

### 4. **ImageMagick / GraphicsMagick**
   - **Pros:**
     - Very powerful image manipulation
     - Excellent text rendering
   - **Cons:**
     - Requires external binary installation
     - More complex deployment
     - Slower than Sharp

### 5. **Puppeteer / Playwright (HTML to Image)**
   - **Pros:**
     - Can use real CSS and web fonts
     - Perfect rendering of web typography
   - **Cons:**
     - Heavy (requires headless browser)
     - Slow performance
     - High memory usage

## Recommended Approach

**For Production:**
1. **Keep current SVG approach** but ensure fonts are properly loaded
2. **Copy font files** to `public/ugc/fonts/` directory (or keep in `fonts/` and ensure they're accessible)
3. **Consider Sharp text rendering** if you need better control or performance

**Quick Fix for Live Site:**
1. Copy Clash Display font files from `fonts/` to `public/ugc/fonts/`
2. The updated code now supports both `.otf` and `.ttf` formats
3. The code will automatically find fonts in either location

## Font File Setup

**Option 1: Copy fonts to public directory (Recommended)**
```bash
# Copy font files to public/ugc/fonts/
cp fonts/ClashDisplay-*.otf public/ugc/fonts/
```

**Option 2: Keep fonts in fonts/ directory**
- The code now checks both locations automatically
- Ensure `fonts/` directory is accessible via HTTP in production

## Testing

To verify fonts are loading correctly:
1. Check the response header `X-UGC-Font`:
   - `clash-display` = Font loaded successfully
   - `fallback` = Using system fonts (font not found)
2. Inspect the generated image - text should match Clash Display style
3. Check server logs for font loading errors
