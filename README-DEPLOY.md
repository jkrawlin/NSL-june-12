# NSL Transport & Services - Auto Cache Bust & Deploy Setup

## ✅ What's Been Implemented

Your app now has **automatic cache busting** that runs on every build and deploy. Here's what was configured:

### 1. **Unique Build IDs** (Cache Busting Core)
- Every build generates a unique timestamp-based build ID
- Next.js automatically appends this to all asset URLs
- Example: `_next/static/build-1732579200000/pages/index.js`

### 2. **Clean Builds**
- Previous builds are automatically cleaned before each new build
- Prevents stale files from being deployed

### 3. **Optimized Cache Headers**
```
HTML/JSON files:     no-cache (always fresh)
JS/CSS files:        1 year cache (with unique build IDs)
Images:              1 week cache with revalidation
Next.js _next/*:     1 year cache (immutable)
```

### 4. **Simple Deployment Commands**

## 🚀 How to Deploy After Every Update

### Quick Deploy (Recommended)
```bash
npm run deploy
```

This single command:
1. ✅ Cleans old builds
2. ✅ Builds with new cache-busting ID
3. ✅ Deploys to Firebase Hosting

### Alternative: PowerShell Script
```powershell
.\deploy.ps1
```

Shows colored progress and detailed status.

## 📋 Available Commands

| Command | Description |
|---------|-------------|
| `npm run deploy` | **Clean → Build → Deploy hosting** |
| `npm run deploy:all` | Clean → Build → Deploy everything |
| `npm run build` | Just build (with auto-clean) |
| `npm run clean` | Just clean .next and out folders |
| `npm run deploy:firestore` | Deploy only Firestore rules |
| `npm run deploy:storage` | Deploy only Storage rules |

## 🔄 Typical Workflow After Updates

1. **Make your changes** to Orders, Drivers, or any module
2. **Test locally** (optional):
   ```bash
   cd app
   npm run dev
   ```
3. **Deploy** from root directory:
   ```bash
   npm run deploy
   ```

That's it! Cache busting happens automatically.

## 🎯 What Happens on Deploy

```
┌─────────────────────────────┐
│  npm run deploy             │
└──────────┬──────────────────┘
           │
           ├─► [1] Clean old builds (.next, out)
           │
           ├─► [2] Generate new build ID: build-1732579200000
           │
           ├─► [3] Build with Next.js
           │       • All assets get unique URLs
           │       • Webpack cache disabled
           │
           └─► [4] Deploy to Firebase
                   • Users get fresh content
                   • No manual cache clearing needed
```

## 🌐 Cache Behavior

### For Users:
- **HTML pages**: Always fetch latest (no-cache)
- **JavaScript/CSS**: Cached forever, but URLs change with each build
- **Images**: Cached for 1 week, then revalidated

### After Deploy:
- Users automatically get the latest version on next page load
- No need for hard refresh (Ctrl+Shift+R)
- Browser only downloads changed files

## 🛠️ How Cache Busting Works

### Before (Old Way):
```
script.js → Cached indefinitely → Users see old code
```

### After (New Way):
```
script.js?build=123 → Cached
Update deployed
script.js?build=456 → New URL = Fresh download
```

Next.js handles this automatically with the `generateBuildId` function.

## 📁 File Changes Made

1. **`app/next.config.js`**
   - Added `generateBuildId` for unique build IDs
   - Disabled webpack cache in production

2. **`package.json`** (root)
   - Added `clean`, `prebuild`, and deploy scripts

3. **`app/package.json`**
   - Added `clean` and `prebuild` scripts

4. **`firebase.json`**
   - Optimized cache headers for different file types
   - HTML: no-cache
   - JS/CSS: immutable with build IDs
   - Images: 1 week cache

5. **`deploy.ps1`**
   - PowerShell script for visual deployment

6. **`DEPLOY.md`**
   - Detailed deployment documentation

## ⚡ Quick Reference

**After making ANY update:**
```bash
npm run deploy
```

**Check what will be deployed:**
```bash
npm run build
# Check app/out folder
```

**Force clean everything:**
```bash
npm run clean
```

## 🔍 Troubleshooting

### "Module not found" errors
- Run `npm install` in both root and app directories

### Deployment fails
- Check Firebase CLI: `firebase --version`
- Login: `firebase login`
- Check project: `firebase projects:list`

### Users still see old content
- This shouldn't happen with the new setup
- If it does, it's likely browser cache
- Hard refresh: `Ctrl+Shift+R` (Windows) or `Cmd+Shift+R` (Mac)

## 📊 Build Output

After successful build, you'll see:
```
✓ Compiled successfully
✓ Collecting page data
✓ Generating static pages
✓ Finalizing page optimization
✓ Build ID: build-1732579200000

Page                Size     First Load JS
┌ ○ /               5.2 kB     85.3 kB
└ ○ /login          3.8 kB     83.9 kB
```

The **Build ID** is your cache buster!

## 🎉 Summary

You now have a **professional deployment pipeline** with:
- ✅ Automatic cache busting on every build
- ✅ One-command deployment
- ✅ Clean builds (no stale files)
- ✅ Optimized caching strategy
- ✅ No manual intervention needed

**Just run `npm run deploy` after every update!**
