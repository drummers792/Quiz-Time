const panels = document.querySelectorAll('[data-state-panel]');
const buttons = document.querySelectorAll('[data-state-button]');

function showState(state) {
  panels.forEach((panel) => {
    panel.hidden = panel.dataset.statePanel !== state;
  });

  buttons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.stateButton === state));
  });
}

buttons.forEach((button) => {
  button.addEventListener('click', () => showState(button.dataset.stateButton));
});
