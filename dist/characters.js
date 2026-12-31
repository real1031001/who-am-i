// IDs are zero-based, left to right in each row of the two portrait sheets.
const characters = [
  {name:'셜록 독스', role:'개 탐정'},
  {name:'에드거 앨런 포우', role:'고양이 추리소설가'},
  {name:'에르큘 포동', role:'명탐정 햄스터'},
  {name:'존 왓슬로', role:'나무늘보 조수'},
  {name:'아르센 쉬팽', role:'괴도 새우'},
  {name:'프랭크 게코', role:'도마뱀 형사'},
  {name:'빅터 후트', role:'부엉이 검사'},
  {name:'셀린 블랑', role:'고양이 스파이'},
  {name:'모리어티 바스커빌', role:'도베르만 교수', bio:'과묵한 교수의 얼굴 뒤에 연쇄살인마의 정체를 숨기고 있다.'}
];

// Keep nicknames, but don't reinterpret a saved human portrait as a new character.
const avatarKey = 'wai-animal-avatar';
const avatarIndex = value => Number.isInteger(value) && characters[value] ? value : 0;
const savedAvatar = () => avatarIndex(Number(localStorage.getItem(avatarKey)));

function portrait(value) {
  const i = avatarIndex(value);
  const {name,role,bio} = characters[i];
  const label = name+' · '+role;
  return `<div class="portrait" role="img" aria-label="${label}" title="${bio?label+' — '+bio:label}"
    style="background-position:${i%3*50}% ${Math.floor(i/3)*50}%"></div>`;
}

function characterGrid(selected,ready,phone=false) {
  const attribute = phone?'data-character':'data-avatar';
  const cards = characters.map(({name,role},i)=>{
    const active = selected===i;
    return `<button type="button" ${attribute}="${i}" class="${active?'selected':''}"
      aria-pressed="${active}" aria-label="${name} · ${role} 선택" ${ready?'disabled':''}>
      ${portrait(i)}<span class="character-info"><strong>${name}</strong><small>${role}</small></span>
    </button>`;
  });
  return `<div class="characters" role="group" aria-label="캐릭터 선택">${cards.join('')}</div>`;
}
