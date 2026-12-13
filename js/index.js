const form = document.querySelector('#quick-join-form');
const input = document.querySelector('#quick-room');

if (form && input) {
  input.addEventListener('input', () => {
    input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    input.removeAttribute('aria-invalid');
  });

  form.addEventListener('submit', (event) => {
    if (!/^[A-Z0-9]{6}$/.test(input.value)) {
      event.preventDefault();
      input.focus();
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.removeAttribute('aria-invalid');
    }
  });
}
