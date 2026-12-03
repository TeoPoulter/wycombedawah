const policyForm = document.querySelector('#policy-sign-form');
const nameField = document.querySelector('#volunteer-name');
const dateField = document.querySelector('#signed-date');
const signatureField = document.querySelector('#volunteer-signature');
const signButton = document.querySelector('#sign-policy');
const signedActions = document.querySelector('#signed-actions');
const agreementField = document.querySelector('#policy-agreed');
let sending = false;
const statusMessage = document.querySelector('#sign-status');
const agreement = policyForm.querySelector('.sign-consent span').textContent.trim();
const submissionUrl = 'https://furqan-institute.x10.mx/stall-policy-email.php';
const today = new Date();
today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
dateField.value = today.toISOString().slice(0, 10);
dateField.max = dateField.value;

function requireNewSignature() {
  signatureField.setCustomValidity('');
  statusMessage.textContent = '';
  if (signedActions.hidden) return;
  signedActions.hidden = true;
  signButton.hidden = false;
  statusMessage.textContent = 'Your details have changed. Select Sign policy again to email the updated acknowledgement.';
}

function cleanName(value) {
  return value.trim().replace(/\s+/g, ' ');
}

policyForm.addEventListener('input', requireNewSignature);
policyForm.addEventListener('change', requireNewSignature);
policyForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sending || !signedActions.hidden) return;
  const name = cleanName(nameField.value);
  const signature = cleanName(signatureField.value);
  if (!name || name.toLowerCase() !== signature.toLowerCase()) {
    signatureField.setCustomValidity('Type the same full name in both the name and signature fields.');
    signatureField.reportValidity();
    return;
  }

  const [year, month, day] = dateField.value.split('-');
  const date = [day, month, year].join('/');
  const submission = {name, signature, date: dateField.value, agreed: agreementField.checked, version: '2026-12-03'};
  sending = true;
  for (const field of policyForm.elements) field.disabled = true;
  signButton.textContent = 'Sending…';
  statusMessage.textContent = 'Submitting your signed acknowledgement…';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(submissionUrl, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(submission), signal: controller.signal
    });
    const result = await response.json();
    if (!response.ok || result.status !== 'accepted') {
      if (response.status === 429) {
        statusMessage.textContent = 'Please wait a little before trying again. Your details are still here.';
        return;
      }
      throw new Error('Email submission unconfirmed');
    }
  } catch {
    statusMessage.textContent = 'We couldn’t confirm the email submission. Your details are still here. Select Sign policy to try again.';
    return;
  } finally {
    clearTimeout(timer);
    for (const field of policyForm.elements) field.disabled = false;
    signButton.textContent = 'Sign policy';
    sending = false;
  }
  document.querySelector('#print-agreement').textContent = agreement;
  document.querySelector('#print-name').textContent = name;
  document.querySelector('#print-signature').textContent = signature;
  document.querySelector('#print-date').textContent = date;
  statusMessage.textContent = '';
  signedActions.hidden = false;
  signButton.hidden = true;
  document.querySelector('#signed-heading').focus();
});

document.querySelector('#print-policy').addEventListener('click', () => window.print());
signButton.disabled = false;
