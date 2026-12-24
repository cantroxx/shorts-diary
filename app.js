(() => {
  "use strict";

  const $ = selector => document.querySelector(selector);
  const screens = document.querySelectorAll("main > section");
  const steps = document.querySelectorAll(".progress li");
  const storageKey = "shorts-diary.v1";
  const feelings = [
    "설렘", "뿌듯함", "당황", "깜짝 놀람", "미안함", "고마움",
    "아쉬움", "웃김", "걱정", "신남", "억울함", "든든함"
  ];
  const weather = { sun: "맑음", partly: "구름 조금", cloud: "흐림", rain: "비", snow: "눈" };
  const fields = ["memo", "number", "name", "title", "story"];
  const dateFormat = new Intl.DateTimeFormat("ko-KR", {
    year: "numeric", month: "long", day: "numeric", weekday: "long"
  });

  function blankDiary() {
    return {
      step: 1, videoId: "", role: "", feelings: [], memo: "",
      number: "", name: "", date: "", weather: "", title: "", story: ""
    };
  }

  function validWeather(value) {
    return typeof value === "string" && Object.prototype.hasOwnProperty.call(weather, value);
  }

  function studentNumber(value) {
    return value.replace(/\D/g, "").slice(0, 4);
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      const restored = blankDiary();
      if (!saved) return restored;

      // 날짜나 선택값 하나가 잘못되어도 작성 중인 글은 살려 둔다.
      fields.forEach(key => {
        if (typeof saved[key] === "string") restored[key] = saved[key];
      });
      restored.number = studentNumber(restored.number);
      if (typeof saved.date === "string" && /^\d{4}년\s*\d{1,2}월\s*\d{1,2}일\s*[월화수목금토일]요일$/.test(saved.date)) {
        restored.date = saved.date;
      }
      if (validWeather(saved.weather)) restored.weather = saved.weather;
      if (Array.isArray(saved.feelings)) {
        restored.feelings = [...new Set(saved.feelings.filter(word => feelings.includes(word)))];
      }

      const video = VIDEOS.find(item => item.id === saved.videoId);
      if (!video) return restored;
      restored.videoId = video.id;
      if (video.roles.includes(saved.role)) restored.role = saved.role;
      if (Number.isInteger(saved.step) && saved.step >= 1 && saved.step <= 5) {
        restored.step = restored.role ? saved.step : Math.min(saved.step, 2);
      }
      if (restored.step === 5 && !restored.story.trim()) restored.step = 4;
      return restored;
    } catch {
      $("#storage-warning").hidden = false;
      return blankDiary();
    }
  }

  let diary = load();

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(diary));
      $("#storage-warning").hidden = true;
    } catch {
      $("#storage-warning").hidden = false;
    }
  }

  function icon(id) {
    return `<svg aria-hidden="true" class="icon"><use href="#${id}"/></svg>`;
  }

  function button(label, onClick) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = label;
    el.addEventListener("click", onClick);
    return el;
  }

  function renderList(selector, items, createItem) {
    const list = $(selector);
    list.textContent = "";
    items.forEach(item => list.append(createItem(item)));
  }

  function highlight(group, selected) {
    for (const el of $(group).children) {
      el.setAttribute("aria-pressed", selected.includes(el.value));
    }
  }

  function showStep(step) {
    diary.step = step;
    const video = VIDEOS.find(item => item.id === diary.videoId);
    const screen = screens[step - 1];

    screens.forEach(section => { section.hidden = section !== screen; });
    steps.forEach((item, index) => {
      item.classList.toggle("done", index < step - 1);
      item.querySelector("b").innerHTML = index < step - 1 ? icon("check") : index + 1;
      if (index === step - 1) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });

    // 다른 단계로 갈 때 재생 중인 영상도 함께 멈춘다.
    $("#player").textContent = "";
    if (step === 2) showVideo(video);
    if (step === 3) showPrompts(video);
    if (step >= 4) {
      if (!diary.date) diary.date = dateFormat.format(new Date());
      screen.querySelector(".date").textContent = diary.date;
      if (step === 4) showEditor();
      else showPhoto(video);
    }
    save();
    screen.querySelector("h1").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function startOver(videoId = "") {
    function reset() {
      diary = { ...blankDiary(), name: diary.name, number: diary.number, videoId };
      fields.forEach(key => { $("#" + key).value = diary[key]; });
      showStep(videoId ? 2 : 1);
    }
    if (!diary.story && !diary.title && !diary.memo && !diary.feelings.length && !diary.weather) {
      reset();
      return;
    }
    const dialog = $("#reset-dialog");
    const title = videoId ? "다른 영상으로 바꿀까요?" : "새 일기를 쓸까요?";
    if (typeof dialog.showModal !== "function") {
      if (window.confirm(title + "\n" + dialog.querySelector("p").textContent)) reset();
      return;
    }
    $("#reset-title").textContent = title;
    dialog.querySelector(".primary").textContent = videoId ? "바꾸기" : "새로 쓰기";
    dialog.returnValue = "";
    dialog.onclose = () => {
      if (dialog.returnValue === "reset") reset();
    };
    dialog.showModal();
  }

  // 학생이 입력한 글은 HTML로 넣지 않고 textContent로만 표시한다.
  function createCard(video, index) {
    const card = button("", () => {
      if (diary.videoId === video.id) showStep(2);
      else startOver(video.id);
    });
    card.className = "video-card";
    card.innerHTML = `
      <span class="thumbnail">
        <img src="https://i.ytimg.com/vi/${video.id}/hqdefault.jpg" alt="">
        <span class="video-index">${String(index + 1).padStart(2, "0")}</span>
        <span class="play">${icon("play")}</span>
      </span>
      <strong>${video.title}</strong>
      <span class="tags">${video.roles.map(role => `<span>${icon("person")}${role}</span>`).join("")}</span>`;
    const image = card.querySelector("img");
    image.onerror = () => { image.hidden = true; };
    $(".video-grid").append(card);
  }

  function loadPlayer(video) {
    const link = $("#open-video");
    link.href = `https://www.youtube.com/watch?v=${video.id}`;
    // file://에서는 YouTube에 필요한 HTTP 리퍼러가 없어 임베드 오류 153이 난다.
    if (location.protocol === "file:") {
      link.hidden = true;
      const poster = document.createElement("a");
      poster.href = link.href;
      poster.target = "_blank";
      poster.rel = "noopener noreferrer";
      poster.innerHTML = `
        <img src="https://i.ytimg.com/vi/${video.id}/hqdefault.jpg" alt="">
        <strong>${icon("play")}새 창에서 영상 보기${icon("external")}</strong>
        <span>영상을 다 보면 이곳으로 돌아와요.</span>`;
      $("#player").append(poster);
      return;
    }

    const frame = document.createElement("iframe");
    frame.title = video.title;
    frame.src = `https://www.youtube-nocookie.com/embed/${video.id}?rel=0&modestbranding=1&playsinline=1`;
    frame.allow = "encrypted-media; picture-in-picture";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    $("#player").append(frame);
  }

  function showVideo(video) {
    loadPlayer(video);
    $("#video-number").textContent = "영상 " + (VIDEOS.indexOf(video) + 1);
    $("#watch h1").textContent = video.title;
    $("#safety").hidden = !video.safety;
    $("#safety").textContent = video.safety || "";

    function updateChoice() {
      highlight("#roles", [diary.role]);
      $("#watch .primary").disabled = !diary.role;
    }

    renderList("#roles", video.roles, role => {
      const choice = button(role, () => {
        diary.role = role;
        updateChoice();
        save();
      });
      choice.value = role;
      choice.innerHTML = `${icon("person")}${role}<span>${icon("check")}</span>`;
      return choice;
    });
    updateChoice();
  }

  function showPrompts(video) {
    $("#perspective").textContent = diary.role + "의 하루";
    renderList("#questions", video.questions, question => {
      const li = document.createElement("li");
      li.textContent = question;
      return li;
    });
    highlight("#feelings", diary.feelings);
  }

  function toggleFeeling(word) {
    if (diary.feelings.includes(word)) {
      diary.feelings = diary.feelings.filter(item => item !== word);
    } else {
      diary.feelings.push(word);
    }
    highlight("#feelings", diary.feelings);
    save();
  }

  function showEditor() {
    const hasFinal = (diary.role.charCodeAt(diary.role.length - 1) - 0xac00) % 28 !== 0;
    $("#i-am").textContent = `나는 ${diary.role}${hasFinal ? "이" : ""}다!`;
    $("#my-memo").textContent = diary.memo.trim();
    highlight("#weather", [diary.weather]);
    renderList("#my-feelings", diary.feelings, word => button(word, () => appendText(word)));
    if (!diary.feelings.length) $("#my-feelings").textContent = "‘생각 열기’에서 마음 낱말을 골라요.";
    updateCount();
    resizeEditor();
  }

  function resizeEditor() {
    const editor = $("#write");
    const story = $("#story");
    // 본문 높이를 재는 순간 페이지가 짧아져 스크롤이 맨 위로 튀지 않게 한다.
    editor.style.minHeight = editor.offsetHeight + "px";
    story.style.height = "0px";
    story.style.height = story.scrollHeight + "px";
    editor.style.removeProperty("min-height");
  }

  function updateCount() {
    const count = Array.from(diary.story).length;
    $("#count").textContent = count + "자";
    $(".counter span").textContent = count >= 200 ? "200자 이상 썼어요!" : "200자 이상 써 봐요.";
    $("#write .primary").disabled = !diary.story.trim();
  }

  function appendText(text) {
    const story = $("#story");
    const space = /\S$/.test(story.value) ? " " : "";
    const end = story.value.length;
    story.setRangeText(space + text + " ", end, end, "end");
    story.dispatchEvent(new Event("input"));
    if (!navigator.maxTouchPoints && !window.matchMedia("(any-pointer: coarse)").matches) {
      story.focus();
    }
  }

  function showPhoto(video) {
    const author = [diary.number && diary.number + "번", diary.name];
    $("#author").textContent = author.filter(Boolean).join("  ");
    $("#final-weather").innerHTML = validWeather(diary.weather)
      ? icon(diary.weather) + weather[diary.weather] : "";
    $("#final-title").textContent = diary.title.trim() || diary.role + "의 하루";
    $("#final-video").textContent = video.title;
    $("#final-role").textContent = diary.role + "의 입장";
    renderList("#final-feelings", diary.feelings, word => {
      const tag = document.createElement("span");
      tag.textContent = word;
      return tag;
    });
    fitStory();
  }

  // 회전하거나 글이 바뀌면 실제 줄바꿈을 재서 한 장에 들어가는 가장 큰 글씨를 찾는다.
  function fitStory() {
    const finish = $("#finish");
    const story = $("#final-story");
    const card = $(".diary");
    const available = Math.ceil(parseFloat(getComputedStyle(finish).minHeight));
    function fits(size) {
      story.style.fontSize = size + "px";
      return finish.offsetHeight <= available && story.scrollWidth <= story.clientWidth;
    }

    story.textContent = diary.story;
    card.classList.remove("compact");
    if (!fits(20)) card.classList.add("compact");
    let min = 14;
    let max = 28;
    // 원문은 그대로 두고 사진에서만 연속된 빈 줄을 한 줄로 줄인다.
    // 그래도 길면 글씨를 더 줄이지 않고 카드 높이가 본문을 따라 늘어난다.
    if (!fits(min)) story.textContent = diary.story.replace(/\n(?:[ \t]*\n){2,}/g, "\n\n");
    while (min < max) {
      const size = Math.ceil((min + max) / 2);
      if (fits(size)) min = size;
      else max = size - 1;
    }
    story.style.fontSize = min + "px";
  }

  function resizePage() {
    // 구형 Safari의 100vh에는 주소창 영역이 포함될 수 있다.
    document.documentElement.style.setProperty("--viewport-height", window.innerHeight + "px");
    if (!$("#write").hidden) resizeEditor();
    if (!$("#finish").hidden) fitStory();
  }

  VIDEOS.forEach(createCard);
  document.querySelectorAll("[data-step]").forEach(el => {
    el.addEventListener("click", () => showStep(Number(el.dataset.step)));
  });
  $("#restart").addEventListener("click", () => startOver());
  document.querySelectorAll("#reset-dialog button").forEach(el => {
    el.addEventListener("click", () => $("#reset-dialog").close(el.value));
  });

  feelings.forEach(word => {
    const choice = button(word, () => toggleFeeling(word));
    choice.value = word;
    $("#feelings").append(choice);
  });
  Object.entries(weather).forEach(([id, label]) => {
    const choice = button("", () => {
      diary.weather = id;
      highlight("#weather", [id]);
      save();
    });
    choice.value = id;
    choice.title = label;
    choice.setAttribute("aria-label", label);
    choice.innerHTML = icon(id);
    $("#weather").append(choice);
  });
  ["그때 나는", "갑자기", "그래서", "다음 날"].forEach(text => {
    $("#starters").append(button(text + "…", () => appendText(text)));
  });

  fields.forEach(key => {
    const input = $("#" + key);
    input.value = diary[key];
    input.addEventListener("input", () => {
      if (key === "number") input.value = studentNumber(input.value);
      diary[key] = input.value;
      if (key === "story") {
        updateCount();
        resizeEditor();
      }
      save();
    });
  });
  resizePage();
  window.addEventListener("resize", resizePage);
  showStep(diary.step);
})();
