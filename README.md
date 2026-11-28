
# IB Imagine AI

**AI Image Generation Platform by IB TECH SOLUTION LTD**

IB Imagine AI is a public AI image-generation website that allows users to turn text descriptions into images using the Fei AI image-generation API.

## Features

- AI image generation from text prompts
- Multiple visual styles
- Anime, 3D Render, Watercolor, Cyberpunk and more
- Responsive mobile-friendly design
- Dark and light themes
- Image downloading and link copying
- Recent creations history
- Local browser image storage where supported
- Simple and user-friendly interface

## Technology

- HTML5
- CSS3
- Vanilla JavaScript
- Fei AI image-generation API

## API Endpoint

IB Imagine AI uses the Fei AI endpoint:

`https://fei-ai.benfeitech.net/api/generate`

Requests are sent using HTTP POST with JSON:

```json
{
  "text": "Your image description"
}
```

## Installation

1. Download or clone this repository.
2. Keep `index.html` and `script.js` in the same directory.
3. Open `index.html` in a modern web browser.
4. Enter an image description and select Generate.

## Deployment

This project can be deployed using Cloudflare Pages, GitHub Pages, Netlify or Vercel.

For Cloudflare Pages, connect this GitHub repository and use:

- Framework preset: None
- Build command: Leave empty
- Build output directory: `/` or the repository root

## Image Storage

Generated image metadata is stored in the browser. Image files are saved locally using IndexedDB when the image provider allows browser access.

Some generated image URLs may be temporary. Users should download images they want to keep.

## Important Notes

- Image generation requires an internet connection.
- Generation availability depends on the Fei AI service.
- API rate limits and availability are controlled by the API provider.
- Browser CORS restrictions may affect image downloading and local image storage.
- This frontend does not include its own server-side user accounts or image database.

## Credits

**Developed for IB TECH SOLUTION LTD**

IT, Technology & Software Development Platform.

**Powered by IB TECH SOLUTION LTD.**
