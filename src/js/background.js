// Background service worker for Gmail API integration

// Utility function for retry logic
async function fetchWithRetry(url, options, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const response = await fetch(url, options);
      if (response.ok) return response;
      
      // If it's a 401, don't retry - need to re-authenticate
      if (response.status === 401) {
        throw new Error('Authentication failed. Please try learning from emails again.');
      }
      
      // If it's a 403, don't retry - permission issue
      if (response.status === 403) {
        throw new Error('Permission denied. Please check your Gmail API access.');
      }
      
      if (i === maxRetries - 1) {
        throw new Error(`API request failed after ${maxRetries} attempts. Status: ${response.status}`);
      }
      
      // Wait before retry (exponential backoff)
      await new Promise(resolve => setTimeout(resolve, 1000 * Math.pow(2, i)));
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      console.log(`Retry ${i + 1}/${maxRetries} for ${url}`);
    }
  }
}

// Enhanced error handling wrapper
async function handleWithErrorHandling(operation, errorContext) {
  try {
    return await operation();
  } catch (error) {
    console.error(`${errorContext}:`, error);
    
    // Provide user-friendly error messages
    let userMessage = error.message;
    
    if (error.message.includes('Authentication failed')) {
      userMessage = 'Please authorize the extension to access your Gmail. Click "Learn from Sent Emails" to re-authenticate.';
    } else if (error.message.includes('Permission denied')) {
      userMessage = 'Gmail API access denied. Please check your Google Cloud Console settings.';
    } else if (error.message.includes('timed out')) {
      userMessage = 'Request timed out. Please try again.';
    } else if (error.message.includes('Failed to fetch')) {
      userMessage = 'Network error. Please check your internet connection and try again.';
    }
    
    return {
      success: false,
      error: userMessage,
      originalError: error.message
    };
  }
}

// Listen for messages from popup and content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background received message:', request);
  
  if (request.action === 'learnFromEmails') {
    console.log('Handling learnFromEmails...');
    handleWithErrorHandling(
      () => handleLearnFromEmails(),
      'Learning from emails'
    ).then(sendResponse);
    return true; // Keep message channel open for async response
  } else if (request.action === 'getAccessToken') {
    handleWithErrorHandling(
      () => getAuthToken(),
      'Getting access token'
    ).then(result => {
      if (result.success) {
        sendResponse({ token: result });
      } else {
        sendResponse({ error: result.error });
      }
    });
    return true;
  } else if (request.action === 'generateDraft') {
    handleWithErrorHandling(
      () => handleGenerateDraft(request.emailText),
      'Generating draft'
    ).then(sendResponse);
    return true;
  }
});

// Get OAuth access token with persistent storage
async function getAuthToken() {
  return new Promise((resolve, reject) => {
    console.log('Calling chrome.identity.getAuthToken...');

    // Add timeout
    const timeout = setTimeout(() => {
      console.error('getAuthToken timed out after 15 seconds');
      reject(new Error('OAuth request timed out - check OAuth consent screen settings'));
    }, 15000);

    // First try to get token non-interactively
    chrome.identity.getAuthToken({ interactive: false }, async (token) => {
      if (chrome.runtime.lastError || !token) {
        console.log('Non-interactive failed, trying interactive...');
        console.log('Error:', chrome.runtime.lastError?.message);

        // Try interactive mode
        chrome.identity.getAuthToken({ interactive: true }, async (token) => {
          clearTimeout(timeout);
          console.log('getAuthToken callback fired');
          console.log('Token:', token);
          console.log('Last error:', chrome.runtime.lastError);

          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else if (!token) {
            reject(new Error('No token returned'));
          } else {
            // Store token persistently
            await chrome.storage.local.set({ accessToken: token });
            resolve(token);
          }
        });
      } else {
        clearTimeout(timeout);
        console.log('Got token non-interactively');
        // Store token persistently
        await chrome.storage.local.set({ accessToken: token });
        resolve(token);
      }
    });
  });
}

// Learn FAQs from sent emails
async function handleLearnFromEmails() {
  console.log('handleLearnFromEmails started');
  try {
    // Get auth token
    console.log('Getting auth token...');
    const token = await getAuthToken();
    console.log('Got token:', token ? 'yes' : 'no');

    // Fetch sent emails
    console.log('Fetching sent emails...');
    const sentEmails = await fetchSentEmails(token);
    console.log('Fetched emails:', sentEmails.length);

    // Extract FAQs from email threads
    console.log('Extracting FAQs...');
    const extractedFAQs = await extractFAQsFromEmails(sentEmails);
    console.log('Extracted FAQs:', extractedFAQs.length);

    // Get existing FAQs
    const result = await chrome.storage.local.get(['faqs']);
    const existingFAQs = result.faqs || [];

    // Merge new FAQs with existing ones (avoid duplicates)
    const mergedFAQs = mergeFAQs(existingFAQs, extractedFAQs);
    console.log('Merged FAQs:', mergedFAQs.length);

    const response = {
      success: true,
      faqs: mergedFAQs,
      newCount: extractedFAQs.length
    };
    console.log('Returning response:', response);
    return response;
  } catch (error) {
    console.error('Error learning from emails:', error);
    console.error('Error stack:', error.stack);
    return {
      success: false,
      error: error.message
    };
  }
}

// Fetch sent emails from Gmail API with retry logic
async function fetchSentEmails(token, maxResults = 50) {
  const response = await fetchWithRetry(
    `https://www.googleapis.com/gmail/v1/users/me/messages?q=in:sent&maxResults=${maxResults}`,
    {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    }
  );

  const data = await response.json();
  const messages = data.messages || [];

  // Fetch full message details for each email with retry logic
  const fullMessages = await Promise.all(
    messages.slice(0, 20).map(async (msg) => { // Limit to 20 for performance
      const msgResponse = await fetchWithRetry(
        `https://www.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=full`,
        {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );
      return msgResponse.json();
    })
  );

  return fullMessages;
}

// Extract FAQs from emails
async function extractFAQsFromEmails(emails) {
  const faqs = [];

  for (const email of emails) {
    try {
      // Get email body
      const body = getEmailBody(email);

      // Get subject
      const subject = getEmailHeader(email, 'Subject');

      // Look for Q&A patterns in the email
      const extractedQA = extractQuestionAnswerPairs(body, subject);
      faqs.push(...extractedQA);
    } catch (error) {
      console.error('Error processing email:', error);
    }
  }

  return faqs;
}

// Get email body from Gmail message
function getEmailBody(message) {
  let body = '';

  if (message.payload.body.data) {
    body = decodeBase64(message.payload.body.data);
  } else if (message.payload.parts) {
    for (const part of message.payload.parts) {
      if (part.mimeType === 'text/plain' && part.body.data) {
        body += decodeBase64(part.body.data);
      }
    }
  }

  return body;
}

// Get email header value
function getEmailHeader(message, headerName) {
  const header = message.payload.headers.find(h => h.name === headerName);
  return header ? header.value : '';
}

// Decode base64 URL-safe string
function decodeBase64(str) {
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  return decodeURIComponent(escape(atob(base64)));
}

// Extract question-answer pairs from email text
function extractQuestionAnswerPairs(body, subject) {
  const faqs = [];

  // Common question patterns for pachysandra nursery
  const questionPatterns = [
    /when (is|should|can|do) (i|we|you).*plant/i,
    /how (do|to|much|many).*plant/i,
    /what (is|are) (the )?(best|ideal|optimal)/i,
    /where (can|should|do)/i,
    /why (do|is|does)/i,
    /(can|will|does) (it|they|this)/i,
    /how (long|often|much)/i,
    /what (about|if)/i
  ];

  // Split email into sentences
  const sentences = body.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 10);

  // Look for questions in subject or body
  if (subject) {
    for (const pattern of questionPatterns) {
      if (pattern.test(subject)) {
        // Use first 2-3 sentences of body as answer
        const answer = sentences.slice(0, 3).join('. ');
        if (answer) {
          faqs.push({
            question: subject,
            answer: answer,
            source: 'email_auto'
          });
        }
        break;
      }
    }
  }

  // Look for inline Q&A patterns
  for (let i = 0; i < sentences.length - 1; i++) {
    const sentence = sentences[i];

    for (const pattern of questionPatterns) {
      if (pattern.test(sentence) && sentence.length < 200) {
        // Next 1-2 sentences could be the answer
        const answer = sentences.slice(i + 1, i + 3).join('. ');
        if (answer && answer.length > 20) {
          faqs.push({
            question: sentence + '?',
            answer: answer,
            source: 'email_auto'
          });
        }
        break;
      }
    }
  }

  return faqs;
}

// Merge FAQs, avoiding duplicates
function mergeFAQs(existing, newFAQs) {
  const merged = [...existing];

  for (const newFaq of newFAQs) {
    // Check for similar questions (simple similarity check)
    const isDuplicate = existing.some(existingFaq => {
      return similarityScore(existingFaq.question, newFaq.question) > 0.7;
    });

    if (!isDuplicate) {
      merged.push(newFaq);
    }
  }

  return merged;
}

// Calculate improved similarity score between two strings
function similarityScore(str1, str2) {
  if (!str1 || !str2) return 0;
  
  const text1 = str1.toLowerCase().trim();
  const text2 = str2.toLowerCase().trim();
  
  // Exact match gets highest score
  if (text1 === text2) return 1.0;
  
  // Check if one contains the other
  if (text1.includes(text2) || text2.includes(text1)) return 0.8;
  
  // Word-based similarity with stemming
  const words1 = text1.split(/\W+/).filter(w => w.length > 2);
  const words2 = text2.split(/\W+/).filter(w => w.length > 2);
  
  if (words1.length === 0 || words2.length === 0) return 0;
  
  // Calculate Jaccard similarity
  const set1 = new Set(words1);
  const set2 = new Set(words2);
  const intersection = new Set([...set1].filter(x => set2.has(x)));
  const union = new Set([...set1, ...set2]);
  
  const jaccard = intersection.size / union.size;
  
  // Boost score for important keywords
  const importantWords = ['plant', 'pachysandra', 'nursery', 'garden', 'soil', 'water', 'sun', 'shade', 'when', 'how', 'what', 'where', 'why'];
  const importantMatches = [...intersection].filter(word => importantWords.includes(word)).length;
  const keywordBoost = importantMatches * 0.1;
  
  return Math.min(1.0, jaccard + keywordBoost);
}

// Handle draft generation request
async function handleGenerateDraft(emailText) {
  try {
    // Get FAQs from storage
    const result = await chrome.storage.local.get(['faqs', 'settings']);
    const faqs = result.faqs || [];
    const settings = result.settings || {};

    if (faqs.length === 0) {
      return {
        success: false,
        error: 'No FAQs available. Please learn from emails first.'
      };
    }

    // Find relevant FAQs
    const relevantFAQs = findRelevantFAQs(emailText, faqs);

    // Generate draft
    const draft = generateDraftResponse(relevantFAQs, settings);

    return {
      success: true,
      draft: draft
    };
  } catch (error) {
    console.error('Error generating draft:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

// Find relevant FAQs based on email content
function findRelevantFAQs(emailText, faqs) {
  const scoredFAQs = faqs.map(faq => ({
    faq,
    score: similarityScore(emailText.toLowerCase(), faq.question.toLowerCase())
  }));

  // Sort by score and take top 3
  scoredFAQs.sort((a, b) => b.score - a.score);
  return scoredFAQs.slice(0, 3).filter(item => item.score > 0.2).map(item => item.faq);
}

// Generate draft response from relevant FAQs
function generateDraftResponse(relevantFAQs, settings) {
  if (relevantFAQs.length === 0) {
    return "Thank you for your inquiry. I'll get back to you shortly with more information.";
  }

  const greeting = settings.greeting || "Thank you for your question!";
  const signature = settings.signature || "Best regards";

  let draft = greeting + "\n\n";

  relevantFAQs.forEach((faq, index) => {
    if (index > 0) draft += "\n\n";
    draft += faq.answer;
  });

  draft += "\n\n" + signature;

  return draft;
}