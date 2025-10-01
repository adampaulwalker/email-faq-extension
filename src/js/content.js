// Content script for Gmail integration

// Wait for Gmail to load
let checkInterval = setInterval(() => {
  if (document.querySelector('[role="main"]')) {
    clearInterval(checkInterval);
    initializeExtension();
  }
}, 1000);

function initializeExtension() {
  console.log('FAQ Email Extension: Initialized');

  // Watch for compose windows
  observeComposeWindows();
}

// Observe DOM for new compose windows
function observeComposeWindows() {
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType === 1) {
          // Check if this is a compose window
          const composeArea = node.querySelector('[aria-label*="compose" i], [role="dialog"]');
          if (composeArea || node.matches('[role="dialog"]')) {
            setTimeout(() => addDraftButton(node), 500);
          }
        }
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

  // Also check existing compose windows
  document.querySelectorAll('[role="dialog"]').forEach(dialog => {
    addDraftButton(dialog);
  });
}

// Add draft generation button to compose window
function addDraftButton(composeWindow) {
  // Avoid adding button multiple times
  if (composeWindow.querySelector('.faq-draft-btn')) {
    return;
  }

  // Find the compose area's toolbar
  const toolbar = composeWindow.querySelector('[role="toolbar"], .btC, .gU');

  if (!toolbar) {
    return;
  }

  // Create button
  const button = document.createElement('button');
  button.className = 'faq-draft-btn';
  button.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <path d="M8 0C3.6 0 0 3.6 0 8s3.6 8 8 8 8-3.6 8-8-3.6-8-8-8zm0 14c-3.3 0-6-2.7-6-6s2.7-6 6-6 6 2.7 6 6-2.7 6-6 6z"/>
      <path d="M8 4C6.3 4 5 5.3 5 7h2c0-.6.4-1 1-1s1 .4 1 1c0 1-1.5 1.5-1.5 2.5V10h2v-.5c0-.5 1.5-1 1.5-2.5 0-1.7-1.3-3-3-3z"/>
      <circle cx="8" cy="11.5" r="1"/>
    </svg>
    <span>Generate FAQ Reply</span>
  `;
  button.title = 'Generate reply based on learned FAQs';

  button.addEventListener('click', (e) => {
    e.preventDefault();
    handleGenerateDraft(composeWindow);
  });

  // Insert button at the end of toolbar
  toolbar.appendChild(button);
}

// Handle draft generation with enhanced error handling
async function handleGenerateDraft(composeWindow) {
  try {
    // Find the email body being replied to
    const emailBody = extractEmailContext(composeWindow);

    if (!emailBody) {
      showNotification('Could not find email content to analyze', 'error');
      return;
    }

    // Show loading state
    showNotification('Generating draft based on your FAQs...', 'info');

    // Send message to background script with timeout
    const response = await Promise.race([
      chrome.runtime.sendMessage({
        action: 'generateDraft',
        emailText: emailBody
      }),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Request timed out')), 10000)
      )
    ]);

    if (response && response.success) {
      // Insert draft into compose area
      insertDraftIntoCompose(composeWindow, response.draft);
      showNotification('Draft generated successfully!', 'success');
    } else {
      const errorMsg = response?.error || 'Failed to generate draft';
      showNotification(errorMsg, 'error');
    }
  } catch (error) {
    console.error('Error generating draft:', error);
    
    // Provide more specific error messages
    let errorMessage = 'Error: ' + error.message;
    if (error.message.includes('timed out')) {
      errorMessage = 'Request timed out. Please try again.';
    } else if (error.message.includes('Extension context invalidated')) {
      errorMessage = 'Extension was reloaded. Please refresh the page and try again.';
    } else if (error.message.includes('Could not establish connection')) {
      errorMessage = 'Connection failed. Please check if the extension is enabled.';
    }
    
    showNotification(errorMessage, 'error');
  }
}

// Extract email context from compose window
function extractEmailContext(composeWindow) {
  // Try to find the quoted email text (the email being replied to)
  const quotedEmail = composeWindow.querySelector('.gmail_quote, [class*="quote"]');

  if (quotedEmail) {
    return quotedEmail.innerText;
  }

  // If no quoted email, try to find subject
  const subjectField = composeWindow.querySelector('input[name="subjectbox"]');

  if (subjectField) {
    return subjectField.value;
  }

  return '';
}

// Insert generated draft into compose area
function insertDraftIntoCompose(composeWindow, draft) {
  // Find the compose text area
  const composeBody = composeWindow.querySelector('[role="textbox"][contenteditable="true"]');

  if (!composeBody) {
    showNotification('Could not find compose area', 'error');
    return;
  }

  // Insert draft at cursor position or beginning
  const selection = window.getSelection();

  if (composeBody.contains(selection.anchorNode)) {
    // Insert at cursor
    document.execCommand('insertText', false, draft);
  } else {
    // Insert at beginning
    const currentText = composeBody.innerText;
    composeBody.innerText = draft + (currentText ? '\n\n' + currentText : '');

    // Focus the compose area
    composeBody.focus();
  }
}

// Show notification to user
function showNotification(message, type = 'info') {
  // Remove existing notification
  const existingNotif = document.querySelector('.faq-notification');
  if (existingNotif) {
    existingNotif.remove();
  }

  // Create notification
  const notification = document.createElement('div');
  notification.className = `faq-notification faq-notification-${type}`;
  notification.textContent = message;

  document.body.appendChild(notification);

  // Auto-remove after 5 seconds
  setTimeout(() => {
    notification.classList.add('faq-notification-fadeout');
    setTimeout(() => notification.remove(), 300);
  }, 5000);
}