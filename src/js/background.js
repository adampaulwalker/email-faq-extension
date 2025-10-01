// Background service worker for Gmail API integration

let accessToken = null;

// Listen for messages from popup and content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background received message:', request);
  if (request.action === 'learnFromEmails') {
    console.log('Handling learnFromEmails...');
    handleLearnFromEmails().then(sendResponse);
    return true; // Keep message channel open for async response
  } else if (request.action === 'getAccessToken') {
    getAuthToken().then(token => sendResponse({ token })).catch(err => sendResponse({ error: err.message }));
    return true;
  } else if (request.action === 'generateDraft') {
    handleGenerateDraft(request.emailText).then(sendResponse);
    return true;
  }
});

// Get OAuth access token
async function getAuthToken() {
  return new Promise((resolve, reject) => {
    console.log('Calling chrome.identity.getAuthToken...');

    // Add timeout
    const timeout = setTimeout(() => {
      console.error('getAuthToken timed out after 15 seconds');
      reject(new Error('OAuth request timed out - check OAuth consent screen settings'));
    }, 15000);

    // First try to get token non-interactively
    chrome.identity.getAuthToken({ interactive: false }, (token) => {
      if (chrome.runtime.lastError || !token) {
        console.log('Non-interactive failed, trying interactive...');
        console.log('Error:', chrome.runtime.lastError?.message);

        // Try interactive mode
        chrome.identity.getAuthToken({ interactive: true }, (token) => {
          clearTimeout(timeout);
          console.log('getAuthToken callback fired');
          console.log('Token:', token);
          console.log('Last error:', chrome.runtime.lastError);

          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else if (!token) {
            reject(new Error('No token returned'));
          } else {
            accessToken = token;
            resolve(token);
          }
        });
      } else {
        clearTimeout(timeout);
        console.log('Got token non-interactively');
        accessToken = token;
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

// Fetch sent emails from Gmail API
async function fetchSentEmails(token, maxResults = 50) {
  const response = await fetch(
    `https://www.googleapis.com/gmail/v1/users/me/messages?q=in:sent&maxResults=${maxResults}`,
    {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    }
  );

  if (!response.ok) {
    throw new Error('Failed to fetch emails from Gmail API');
  }

  const data = await response.json();
  const messages = data.messages || [];

  // Fetch full message details for each email
  const fullMessages = await Promise.all(
    messages.slice(0, 20).map(async (msg) => { // Limit to 20 for performance
      const msgResponse = await fetch(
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

// Calculate simple similarity score between two strings
function similarityScore(str1, str2) {
  const words1 = str1.toLowerCase().split(/\W+/);
  const words2 = str2.toLowerCase().split(/\W+/);
  const intersection = words1.filter(w => words2.includes(w));
  return (2 * intersection.length) / (words1.length + words2.length);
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