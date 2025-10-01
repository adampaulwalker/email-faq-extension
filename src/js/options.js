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

// Save settings to storage with loading state
async function saveSettings() {
  const saveBtn = document.getElementById('saveBtn');
  const originalText = saveBtn.textContent;
  
  // Show loading state
  saveBtn.textContent = 'Saving...';
  saveBtn.disabled = true;
  saveBtn.style.opacity = '0.6';

  try {
    const settings = {
      greeting: document.getElementById('greeting').value.trim(),
      signature: document.getElementById('signature').value.trim(),
      businessName: document.getElementById('businessName').value.trim(),
      businessInfo: document.getElementById('businessInfo').value.trim(),
      maxEmails: parseInt(document.getElementById('maxEmails').value) || 50
    };

    await chrome.storage.local.set({ settings });
    showStatus('Settings saved successfully!', 'success');
  } catch (error) {
    console.error('Error saving settings:', error);
    showStatus('Error saving settings. Please try again.', 'error');
  } finally {
    // Restore button state
    saveBtn.textContent = originalText;
    saveBtn.disabled = false;
    saveBtn.style.opacity = '1';
  }
}

// Clear all FAQs with loading state
async function clearAllFAQs() {
  if (!confirm('Are you sure you want to delete ALL learned FAQs? This cannot be undone.')) {
    return;
  }

  if (!confirm('This is your last chance. Really delete all FAQs?')) {
    return;
  }

  const clearBtn = document.getElementById('clearBtn');
  const originalText = clearBtn.textContent;
  
  // Show loading state
  clearBtn.textContent = 'Deleting...';
  clearBtn.disabled = true;
  clearBtn.style.opacity = '0.6';

  try {
    await chrome.storage.local.set({ faqs: [] });
    showStatus('All FAQs have been deleted.', 'success');
  } catch (error) {
    console.error('Error clearing FAQs:', error);
    showStatus('Error clearing FAQs. Please try again.', 'error');
  } finally {
    // Restore button state
    clearBtn.textContent = originalText;
    clearBtn.disabled = false;
    clearBtn.style.opacity = '1';
  }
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