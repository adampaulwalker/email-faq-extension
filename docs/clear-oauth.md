# If OAuth is still not working after waiting:

Try clearing cached OAuth tokens:

1. Open the service worker console (chrome://extensions/ -> service worker)
2. Run this command:

```javascript
chrome.identity.clearAllCachedAuthTokens(() => {
  console.log('Cleared all cached auth tokens');
});
```

3. Then try "Learn from Sent Emails" again
