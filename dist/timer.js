// Keep the same timer while a player switches between asking and guessing.
const stageTimer = document.createElement('span');
stageTimer.id = 'timer';
stageTimer.className = 'timer';
stageTimer.setAttribute('role', 'timer');
stageTimer.setAttribute('aria-label', '남은 시간');

function placeTimer(panel) {
  const row = document.createElement('div');
  row.className = 'timer-row';
  const input = panel.querySelector('input');
  if (input) {
    const label = input.labels[0];
    input.before(row);
    if (label) row.append(label);
  } else {
    panel.prepend(row);
  }
  row.append(stageTimer);
  return row;
}

function showTime(seconds, isTurn) {
  const text = seconds + '초';
  if (stageTimer.textContent !== text) stageTimer.textContent = text;
  const urgent = isTurn && seconds <= 10;
  stageTimer.classList.toggle('urgent', urgent);
  return urgent;
}
