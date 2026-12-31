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

// Both the room creator and the preview use native, keyboard-accessible choices.
function durationFields({questionSeconds=30,answerSeconds=30}={}) {
  const field=(key,legend,selected)=>`
    <fieldset class="duration-field">
      <legend>${legend}</legend>
      <div class="duration-options">
        ${[30,60,90,120].map(seconds=>`
          <label>
            <input type="radio" name="${key}" value="${seconds}" ${selected===seconds?'checked':''}>
            <span>${seconds}초</span>
          </label>`).join('')}
      </div>
    </fieldset>`;
  return `<div class="duration-fields">
    ${field('questionSeconds','질문 시간 <small>정답 도전 포함</small>',questionSeconds)}
    ${field('answerSeconds','답변 시간',answerSeconds)}
  </div>`;
}

function readDurations() {
  return {
    questionSeconds:Number(document.querySelector('input[name="questionSeconds"]:checked').value),
    answerSeconds:Number(document.querySelector('input[name="answerSeconds"]:checked').value)
  };
}
