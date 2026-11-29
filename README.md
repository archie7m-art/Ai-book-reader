# DocuPulse Voice

Static web application ready for GitHub and Vercel deployment.

## Included Files
- `index.html`: Main UI shell with single wide workspace, right-rail PDF toggle, and in-memory API connection modal.
- `styles.css`: Responsive dark-mode styling.
- `app.js`: Page-aware PDF reader, Web Speech voice controller, and live Gemini API session logic.
- `vercel.json`: Static Vercel routing and security headers.
- `.github/workflows/validate.yml`: GitHub Actions check verifying required deployment files.

## Quick Deploy
1. Unzip and upload all files to the root of a GitHub repository.
2. Import that GitHub repository in Vercel (**Framework Preset: Other**) and click **Deploy**.
