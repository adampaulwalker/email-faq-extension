// Popup script for FAQ management

console.log('Popup script loaded');

let faqs = [];

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  console.log('DOMContentLoaded fired');
  await loadFAQs();
  renderFAQs();
  updateStats();

  // Event listeners
  const learnBtn = document.getElementById('learnBtn');
  console.log('Learn button:', learnBtn);
  learnBtn.addEventListener('click', learnFromEmails);
  document.getElementById('addBtn').addEventListener('click', showAddForm);
  document.getElementById('clearAuthBtn').addEventListener('click', clearAuthCache);
  document.getElementById('saveFaqBtn').addEventListener('click', saveNewFAQ);
  document.getElementById('cancelAddBtn').addEventListener('click', hideAddForm);
});

// Load FAQs from storage
async function loadFAQs() {
  const result = await chrome.storage.local.get(['faqs']);
  faqs = result.faqs || [];
}

// Save FAQs to storage
async function saveFAQs() {
  await chrome.storage.local.set({ faqs });
}

// Render FAQ list
function renderFAQs() {
  const faqList = document.getElementById('faqList');

  if (faqs.length === 0) {
    faqList.innerHTML = '<p style="color: #5f6368; font-size: 13px;">No FAQs yet. Click "Learn from Sent Emails" or add manually.</p>';
    return;
  }

  faqList.innerHTML = faqs.map((faq, index) => `
    <div class="faq-item">
      <div class="faq-question">Q: ${escapeHtml(faq.question)}</div>
      <div class="faq-answer">A: ${escapeHtml(faq.answer)}</div>
      <div class="faq-actions">
        <button class="edit-btn" data-index="${index}">Edit</button>
        <button class="delete-btn" data-index="${index}">Delete</button>
      </div>
    </div>
  `).join('');

  // Add event listeners for edit and delete buttons
  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', (e) => deleteFAQ(parseInt(e.target.dataset.index)));
  });

  document.querySelectorAll('.edit-btn').forEach(btn => {
    btn.addEventListener('click', (e) => editFAQ(parseInt(e.target.dataset.index)));
  });
}

// Update statistics
function updateStats() {
  document.getElementById('faqCount').textContent = faqs.length;
}

// Show status message
function showStatus(message, type = 'info') {
  const statusEl = document.getElementById('status');
  statusEl.textContent = message;
  statusEl.className = type;
  statusEl.classList.remove('hidden');

  setTimeout(() => {
    statusEl.classList.add('hidden');
  }, 5000);
}

// Learn from sent emails with loading state
async function learnFromEmails() {
  console.log('learnFromEmails called');
  
  // Show loading state
  const learnBtn = document.getElementById('learnBtn');
  const originalText = learnBtn.textContent;
  learnBtn.textContent = 'Analyzing emails...';
  learnBtn.disabled = true;
  learnBtn.style.opacity = '0.6';
  
  showStatus('Analyzing your sent emails... This may take a moment.', 'info');

  try {
    // Send message to background script to fetch and analyze emails
    console.log('Sending message to background script...');
    const response = await chrome.runtime.sendMessage({ action: 'learnFromEmails' });
    console.log('Response from background:', response);

    console.log('response.success:', response.success);
    if (response.success) {
      console.log('Setting faqs to:', response.faqs);
      faqs = response.faqs;
      console.log('Saving FAQs...');
      await saveFAQs();
      console.log('Rendering FAQs...');
      renderFAQs();
      console.log('Updating stats...');
      updateStats();
      showStatus(`Successfully learned ${response.newCount} new FAQ(s)!`, 'success');
    } else {
      showStatus(response.error || 'Failed to learn from emails', 'error');
    }
  } catch (error) {
    console.error('Error learning from emails:', error);
    
    // Provide more specific error messages
    let errorMessage = 'Error: ' + error.message;
    if (error.message.includes('Extension context invalidated')) {
      errorMessage = 'Extension was reloaded. Please refresh the page and try again.';
    } else if (error.message.includes('Could not establish connection')) {
      errorMessage = 'Connection failed. Please check if the extension is enabled and try again.';
    }
    
    showStatus(errorMessage, 'error');
  } finally {
    // Restore button state
    learnBtn.textContent = originalText;
    learnBtn.disabled = false;
    learnBtn.style.opacity = '1';
  }
}

// Clear OAuth cache
function clearAuthCache() {
  chrome.identity.clearAllCachedAuthTokens(() => {
    showStatus('OAuth cache cleared. Try "Learn from Sent Emails" again.', 'success');
  });
}

// Show add FAQ form
function showAddForm() {
  document.getElementById('addFaqForm').classList.remove('hidden');
  document.getElementById('newQuestion').focus();
}

// Hide add FAQ form
function hideAddForm() {
  document.getElementById('addFaqForm').classList.add('hidden');
  document.getElementById('newQuestion').value = '';
  document.getElementById('newAnswer').value = '';
}

// Save new FAQ with loading state
async function saveNewFAQ() {
  const question = document.getElementById('newQuestion').value.trim();
  const answer = document.getElementById('newAnswer').value.trim();

  if (!question || !answer) {
    showStatus('Please fill in both question and answer', 'error');
    return;
  }

  // Show loading state
  const saveBtn = document.getElementById('saveFaqBtn');
  const originalText = saveBtn.textContent;
  saveBtn.textContent = 'Saving...';
  saveBtn.disabled = true;
  saveBtn.style.opacity = '0.6';

  try {
    faqs.push({ question, answer, source: 'manual' });
    await saveFAQs();
    renderFAQs();
    updateStats();
    hideAddForm();
    showStatus('FAQ added successfully!', 'success');
  } catch (error) {
    console.error('Error saving FAQ:', error);
    showStatus('Error saving FAQ. Please try again.', 'error');
  } finally {
    // Restore button state
    saveBtn.textContent = originalText;
    saveBtn.disabled = false;
    saveBtn.style.opacity = '1';
  }
}

// Delete FAQ with loading state
async function deleteFAQ(index) {
  if (confirm('Are you sure you want to delete this FAQ?')) {
    try {
      faqs.splice(index, 1);
      await saveFAQs();
      renderFAQs();
      updateStats();
      showStatus('FAQ deleted', 'info');
    } catch (error) {
      console.error('Error deleting FAQ:', error);
      showStatus('Error deleting FAQ. Please try again.', 'error');
    }
  }
}

// Edit FAQ
function editFAQ(index) {
  const faq = faqs[index];
  document.getElementById('newQuestion').value = faq.question;
  document.getElementById('newAnswer').value = faq.answer;
  showAddForm();

  // Replace save button behavior temporarily
  const saveBtn = document.getElementById('saveFaqBtn');
  const newSaveBtn = saveBtn.cloneNode(true);
  saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);

  newSaveBtn.addEventListener('click', async () => {
    const question = document.getElementById('newQuestion').value.trim();
    const answer = document.getElementById('newAnswer').value.trim();

    if (!question || !answer) {
      showStatus('Please fill in both question and answer', 'error');
      return;
    }

    faqs[index] = { question, answer, source: faq.source };
    await saveFAQs();
    renderFAQs();
    updateStats();
    hideAddForm();
    showStatus('FAQ updated successfully!', 'success');

    // Restore original save button
    location.reload();
  });
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}