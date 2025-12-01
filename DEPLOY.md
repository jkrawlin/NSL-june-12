# Deployment Guide

## Quick Deploy (Recommended)
After making any updates to the app, run:
```bash
npm run deploy
```

This will:
1. Clean previous builds (.next and out folders)
2. Build the app with cache busting (unique build ID)
3. Deploy to Firebase Hosting

## Alternative Deploy Commands

### Deploy only hosting (fastest)
```bash
npm run deploy:hosting
```

### Deploy everything (hosting + firestore + storage)
```bash
npm run deploy:all
```

### Deploy only Firestore rules
```bash
npm run deploy:firestore
```

### Deploy only Storage rules
```bash
npm run deploy:storage
```

### Manual clean build
```bash
npm run clean
npm run build
```

## Cache Busting Strategy

The app implements automatic cache busting through:

1. **Build ID Generation**: Each build gets a unique timestamp-based ID
2. **Webpack Cache Disabled**: Production builds don't use webpack cache
3. **Firebase Headers**: 
   - HTML/JSON: `no-cache, no-store, must-revalidate`
   - JS/CSS: `max-age=31536000, immutable` (with unique build IDs)
   - Images: `max-age=604800, must-revalidate` (1 week)
   - Next.js assets: `max-age=31536000, immutable`

## Typical Workflow

After making changes to any module (Orders, Drivers, etc.):

```bash
# Test locally first
cd app
npm run dev

# When ready to deploy
cd ..
npm run deploy
```

## Troubleshooting

If users see old cached content:
1. The app is already configured to bust cache automatically
2. Users may need to do a hard refresh: `Ctrl+Shift+R` (Windows) or `Cmd+Shift+R` (Mac)
3. Clear browser cache if needed

## Firebase Project

- Project ID: `nsltransportandservices`
- Hosting URL: Will be shown after deployment
