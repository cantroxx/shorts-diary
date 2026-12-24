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

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (!saved) return blankDiary();
      const video = VIDEOS.find(item => item.id === saved.videoId);
      if (!fields.every(key => typeof saved[key] === "string") ||
          !Array.isArray(saved.feelings) || !saved.feelings.every(word => feelings.includes(word)) ||
          !Number.isInteger(saved.step) || saved.step < 1 || saved.step > 5 ||
          (saved.step > 1 && !video) || (saved.step > 2 && !video.roles.includes(saved.role))) {
        return blankDiary();
      }
      return saved;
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
    el.textContent = label;
    el.addEventListener("click", onClick);
    return el;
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
    $("#player").replaceChildren();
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
    if (diary.story || diary.title || diary.memo || diary.feelings.length || diary.weather) {
      const dialog = $("#reset-dialog");
      dialog.returnValue = "";
      dialog.onclose = () => {
        if (dialog.returnValue === "reset") reset();
      };
      dialog.showModal();
    } else {
      reset();
    }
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
    frame.allow = "encrypted-media; picture-in-picture; fullscreen";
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

    $("#roles").replaceChildren(...video.roles.map(role => {
      const choice = button(role, () => {
        diary.role = role;
        updateChoice();
        save();
      });
      choice.value = role;
      choice.innerHTML = `${icon("person")}${role}<span>${icon("check")}</span>`;
      return choice;
    }));
    updateChoice();
  }

  function showPrompts(video) {
    $("#perspective").textContent = diary.role + "의 하루";
    $("#questions").replaceChildren(...video.questions.map(question => {
      const li = document.createElement("li");
      li.textContent = question;
      return li;
    }));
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
    $("#my-feelings").replaceChildren(...diary.feelings.map(word => button(word, () => appendText(word))));
    if (!diary.feelings.length) $("#my-feelings").textContent = "‘생각 열기’에서 마음 낱말을 골라요.";
    updateCount();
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
    story.focus();
    story.scrollTop = story.scrollHeight;
  }

  function showPhoto(video) {
    const author = [diary.number && diary.number + "번", diary.name];
    $("#author").textContent = author.filter(Boolean).join("  ");
    $("#final-weather").innerHTML = Object.hasOwn(weather, diary.weather)
      ? icon(diary.weather) + weather[diary.weather] : "";
    $("#final-title").textContent = diary.title.trim() || diary.role + "의 하루";
    $("#final-video").textContent = video.title;
    $("#final-role").textContent = diary.role + "의 입장";
    $("#final-story").textContent = diary.story;
    $("#final-feelings").replaceChildren(...diary.feelings.map(word => {
      const tag = document.createElement("span");
      tag.textContent = word;
      return tag;
    }));
    fitStory();
  }

  // 회전하거나 글이 바뀌면 실제 줄바꿈을 재서 한 장에 들어가는 가장 큰 글씨를 찾는다.
  function fitStory() {
    if (diary.step !== 5) return;
    const story = $("#final-story");
    const card = $(".diary");
    function fits(size) {
      story.style.fontSize = size + "px";
      return story.scrollHeight <= story.clientHeight && story.scrollWidth <= story.clientWidth;
    }
    card.classList.remove("compact", "reflow");
    if (!fits(20)) card.classList.add("compact");
    // 빈 줄이 많아도 사진에서는 글자를 더 줄이기 전에 문단을 이어 본다.
    if (!fits(20)) card.classList.add("reflow");
    let min = 1;
    let max = 28;
    while (min < max) {
      const size = Math.ceil((min + max) / 2);
      if (fits(size)) min = size;
      else max = size - 1;
    }
    story.style.fontSize = min + "px";
  }

  VIDEOS.forEach(createCard);
  document.querySelectorAll("[data-step]").forEach(el => {
    el.addEventListener("click", () => showStep(Number(el.dataset.step)));
  });
  $("#restart").addEventListener("click", () => startOver());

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
      diary[key] = input.value;
      if (key === "story") updateCount();
      save();
    });
  });
  new ResizeObserver(fitStory).observe($("#finish"));
  showStep(diary.step);
})();
