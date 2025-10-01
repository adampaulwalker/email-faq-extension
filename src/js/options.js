// Options page script

// Load settings on page load
document.addEventListener('DOMContentLoaded', async () => {
  await loadSettings();

  // Event listeners
  document.getElementById('saveBtn').addEventListener('click', saveSettings);
  document.getElementById('clearBtn').addEventListener('click', clearAllFAQs);
});

// Load settings from storage
async function loadSettings() {
  const result = await chrome.storage.local.get(['settings']);
  const settings = result.settings || {};

  document.getElementById('greeting').value = settings.greeting || '';
  document.getElementById('signature').value = settings.signature || '';
  document.getElementById('businessName').value = settings.businessName || '';
  document.getElementById('businessInfo').value = settings.businessInfo || '';
  document.getElementById('maxEmails').value = settings.maxEmails || 50;
}

// Save settings to storage
async function saveSettings() {
  const settings = {
    greeting: document.getElementById('greeting').value.trim(),
    signature: document.getElementById('signature').value.trim(),
    businessName: document.getElementById('businessName').value.trim(),
    businessInfo: document.getElementById('businessInfo').value.trim(),
    maxEmails: parseInt(document.getElementById('maxEmails').value) || 50
  };

  await chrome.storage.local.set({ settings });
  showStatus('Settings saved successfully!', 'success');
}

// Clear all FAQs
async function clearAllFAQs() {
  if (!confirm('Are you sure you want to delete ALL learned FAQs? This cannot be undone.')) {
    return;
  }

  if (!confirm('This is your last chance. Really delete all FAQs?')) {
    return;
  }

  await chrome.storage.local.set({ faqs: [] });
  showStatus('All FAQs have been deleted.', 'success');
}

// Show status message
function showStatus(message, type) {
  const statusEl = document.getElementById('status');
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;

  setTimeout(() => {
    statusEl.className = 'status';
  }, 5000);
}