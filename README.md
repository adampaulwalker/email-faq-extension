# FAQ Email Extension - Chrome Extension

A Chrome extension that learns FAQs from your sent emails and helps auto-draft replies for your pachysandra nursery business.

## Features

- **Learn from Emails**: Automatically extract Q&A patterns from your sent Gmail messages
- **Manual FAQ Management**: Add, edit, and delete FAQs through an intuitive interface
- **Smart Draft Generation**: Auto-generate email replies based on learned FAQs
- **Gmail Integration**: Seamless integration with Gmail's compose interface
- **Privacy-First**: All processing happens locally in your browser

## Installation

### 1. Set Up Google Cloud Project

Before installing the extension, you need to set up OAuth credentials:

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable the **Gmail API**:
   - Go to "APIs & Services" > "Library"
   - Search for "Gmail API"
   - Click "Enable"
4. Create OAuth 2.0 credentials:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "OAuth client ID"
   - Choose "Chrome Extension" as application type
   - Get your extension ID (see below) and add it
   - Download the credentials

### 2. Get Your Extension ID

1. Go to `chrome://extensions/`
2. Enable "Developer mode" (top right)
3. Click "Load unpacked"
4. Select the `email-faq-extension` folder
5. Copy the extension ID shown under your extension

### 3. Configure OAuth

1. Go back to Google Cloud Console
2. Edit your OAuth client ID
3. Add your extension ID to "Authorized redirect URIs":
   ```
   https://YOUR_EXTENSION_ID.chromiumapp.org/
   ```
4. Copy the Client ID

### 4. Update manifest.json

1. Open `manifest.json` in the extension folder
2. Replace `YOUR_CLIENT_ID.apps.googleusercontent.com` with your actual Client ID
3. Save the file

### 5. Reload Extension

1. Go to `chrome://extensions/`
2. Click the reload icon on your extension
3. The extension is now ready to use!

## Usage

### Learning FAQs from Your Emails

1. Click the extension icon in your Chrome toolbar
2. Click "Learn from Sent Emails"
3. Authorize Gmail access when prompted
4. The extension will analyze your sent emails and extract Q&A patterns
5. Review the learned FAQs in the popup

### Adding FAQs Manually

1. Click the extension icon
2. Click "+ Add FAQ"
3. Enter the question and answer
4. Click "Save FAQ"

### Generating Email Drafts

1. Open Gmail and compose or reply to an email
2. Look for the "Generate FAQ Reply" button in the compose toolbar
3. Click the button to generate a draft based on your FAQs
4. Review and edit the generated draft before sending

### Customizing Settings

1. Right-click the extension icon and select "Options"
2. Configure:
   - Email greeting and signature
   - Business information
   - Number of emails to analyze
3. Click "Save Settings"

## How It Works

### FAQ Learning

The extension analyzes your sent emails looking for:
- Common question patterns (when, how, what, where, why)
- Question-answer pairs in email threads
- Frequently discussed topics

### Draft Generation

When you click "Generate FAQ Reply":
1. The extension reads the incoming email content
2. Matches it against your learned FAQs
3. Selects the most relevant FAQs (based on similarity)
4. Generates a draft response combining relevant answers
5. Inserts the draft into your compose window

## Privacy & Security

- All data is stored locally in your browser
- The extension only reads sent emails when you click "Learn from Emails"
- No data is sent to external servers
- Generated drafts are suggestions - you have full control before sending

## Troubleshooting

### "Failed to fetch emails from Gmail API"

- Make sure you've authorized the extension to access Gmail
- Check that the Gmail API is enabled in Google Cloud Console
- Verify your OAuth credentials are correctly configured

### "No FAQs available"

- Click "Learn from Sent Emails" to extract FAQs from your emails
- Or manually add FAQs using the "+ Add FAQ" button

### Button not appearing in Gmail

- Refresh the Gmail page
- Make sure you're on mail.google.com
- Check that the extension is enabled in chrome://extensions/

## Development

### Project Structure

```
email-faq-extension/
├── manifest.json           # Extension configuration
├── popup.html             # Main popup UI
├── options.html           # Settings page
├── scripts/
│   ├── popup.js          # Popup logic
│   ├── options.js        # Settings logic
│   ├── background.js     # Background service worker (Gmail API)
│   ├── content.js        # Gmail integration script
│   └── content.css       # Gmail UI styles
└── icons/                # Extension icons (to be added)
```

### Adding Icons

Create icons in these sizes and save them in the `icons/` folder:
- 16x16 pixels: `icon16.png`
- 48x48 pixels: `icon48.png`
- 128x128 pixels: `icon128.png`

## Future Enhancements

- AI-powered FAQ matching using embeddings
- Support for multiple email accounts
- Export/import FAQ database
- Analytics on most-used FAQs
- Template variables for personalization
- Multi-language support

## License

MIT License - feel free to modify and use for your business!

## Support

For issues or questions, please open an issue on GitHub.