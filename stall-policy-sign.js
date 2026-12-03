const policyForm = document.querySelector('#policy-sign-form');
const nameField = document.querySelector('#volunteer-name');
const dateField = document.querySelector('#signed-date');
const signatureField = document.querySelector('#volunteer-signature');
const signButton = document.querySelector('#sign-policy');
const signedActions = document.querySelector('#signed-actions');
const shareLink = document.querySelector('#share-policy');
const statusMessage = document.querySelector('#sign-status');
const agreement = policyForm.querySelector('.sign-consent span').textContent.trim();
const policyUrl = document.querySelector('link[rel="canonical"]').href;
const today = new Date();
today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
dateField.value = today.toISOString().slice(0, 10);
dateField.max = dateField.value;

function requireNewSignature() {
  signatureField.setCustomValidity('');
  if (signedActions.hidden) return;
  signedActions.hidden = true;
  shareLink.removeAttribute('href');
  signButton.hidden = false;
  statusMessage.textContent = 'Your details have changed. Select Sign policy again to share or print.';
}

function cleanName(value) {
  return value.trim().replace(/\s+/g, ' ');
}

policyForm.addEventListener('input', requireNewSignature);
policyForm.addEventListener('change', requireNewSignature);
policyForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = cleanName(nameField.value);
  const signature = cleanName(signatureField.value);
  if (!name || name.toLowerCase() !== signature.toLowerCase()) {
    signatureField.setCustomValidity('Type the same full name in both the name and signature fields.');
    signatureField.reportValidity();
    return;
  }

  const [year, month, day] = dateField.value.split('-');
  const date = [day, month, year].join('/');
  const acknowledgement = [
    'Wycombe Da’wah stall policy — signed acknowledgement',
    policyUrl, '', agreement, '',
    'Full name: ' + name, 'Signature: ' + signature, 'Date: ' + date
  ].join('\n');
  shareLink.href = 'https://wa.me/?text=' + encodeURIComponent(acknowledgement);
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
