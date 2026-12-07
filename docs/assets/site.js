document.addEventListener("DOMContentLoaded", () => {
  const replayFrames = document.querySelectorAll("iframe.axial-chaos-embed");
  const syncReplayTheme = frame => {
    const root = frame.contentDocument?.documentElement;
    if (root) root.dataset.theme = document.documentElement.dataset.theme;
  };

  if (replayFrames.length) {
    const themeObserver = new MutationObserver(() => replayFrames.forEach(syncReplayTheme));
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }

  for (const frame of replayFrames) {
    let observer;
    const fitReplay = () => {
      observer?.disconnect();
      const body = frame.contentDocument?.querySelector("main#report")?.parentElement;
      if (!body) return;

      syncReplayTheme(frame);

      const resize = () => {
        const borderHeight = frame.offsetHeight - frame.clientHeight;
        const contentHeight = Math.max(body.scrollHeight, body.getBoundingClientRect().height);
        frame.style.height = `${Math.ceil(contentHeight) + borderHeight}px`;
      };
      observer = new ResizeObserver(resize);
      observer.observe(body);
      resize();
    };
    frame.addEventListener("load", fitReplay);
    fitReplay();
  }

  const navbar = document.querySelector("body > .navbar");
  if (!navbar) return;

  const label = navbar.querySelector(":scope > .flex-1 > a > span");
  if (label?.textContent.trim() === "Valid State") {
    const valid = document.createElement("span");
    valid.className = "brand-valid";
    valid.textContent = "Valid";

    const state = document.createElement("span");
    state.textContent = "State";

    label.replaceChildren(valid, document.createTextNode(" "), state);
  }

  const links = navbar.querySelectorAll(".menu-horizontal > li > a");
  if (!links.length) return;

  for (const link of links) {
    const target = new URL(link.href, location.href).pathname;
    const inWriting = target === "/writing/index.html" && location.pathname.startsWith("/blog/");
    if (target === location.pathname || inWriting) {
      link.setAttribute("aria-current", "page");
    }
  }

  // The generated palette menu is hidden; a plain toggle replaces it.
  const themeToggles = [];
  const syncThemeToggles = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    for (const button of themeToggles) {
      button.textContent = next;
      button.setAttribute("aria-label", `Switch to ${next} theme`);
    }
  };
  const addThemeToggle = parent => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "theme-toggle";
    button.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      localStorage.setItem("theme", next);
      syncThemeToggles();
    });
    themeToggles.push(button);
    parent.append(button);
  };
  addThemeToggle(navbar);
  const homeLinks = document.querySelector(".validstate-topics");
  if (homeLinks) addThemeToggle(homeLinks);
  syncThemeToggles();

  const menu = document.createElement("details");
  menu.className = "site-mobile-menu";

  const toggle = document.createElement("summary");
  toggle.setAttribute("aria-label", "Open navigation menu");
  const icon = document.createElement("span");
  icon.className = "site-mobile-menu-icon";
  icon.setAttribute("aria-hidden", "true");
  toggle.append(icon);

  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Site navigation");
  for (const link of links) nav.append(link.cloneNode(true));

  menu.append(toggle, nav);
  navbar.prepend(menu);
  navbar.classList.add("has-site-mobile-menu");

  if (/^\/blog\/tags\/[^/]+\.html$/.test(location.pathname)) {
    document.body.classList.add("validstate-reference-page", "validstate-tag-page");
    const tagPage = document.querySelector(".livedocs-blog");
    if (tagPage) {
      const back = document.createElement("a");
      back.className = "reference-back";
      back.href = "/writing/index.html";
      back.textContent = "← all writing";
      tagPage.prepend(back);
    }
  } else if (location.pathname.startsWith("/api/")) {
    document.body.classList.add("validstate-reference-page", "validstate-api-page");
    const apiContent = document.querySelector(".drawer-content main > div");
    if (apiContent) {
      const back = document.createElement("nav");
      back.className = "reference-back";
      back.setAttribute("aria-label", "Reference navigation");
      const project = document.createElement("a");
      project.href = "/projects.html";
      project.textContent = "Projects";
      const packageLink = document.createElement("a");
      packageLink.href = "/api/packages/Axial.Process.html";
      packageLink.textContent = "Axial.Process API";
      back.append(project, document.createTextNode(" / "), packageLink);
      apiContent.prepend(back);
    }
  }

  document.addEventListener("click", event => {
    if (!menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") menu.open = false;
  });

  for (const tags of document.querySelectorAll(".livedocs-post-preview .livedocs-post-tags")) {
    const names = tags.textContent.split(",").map(tag => tag.trim()).filter(Boolean);
    tags.replaceChildren();
    for (const name of names) {
      const link = document.createElement("a");
      link.href = `/blog/tags/${encodeURIComponent(name)}.html`;
      link.textContent = name;
      tags.append(link);
    }
  }

  const postMeta = document.querySelector(".livedocs-blog-meta");
  const postTitle = postMeta?.nextElementSibling;
  if (postTitle?.tagName === "H1") {
    postMeta.querySelector("nav")?.remove();
    postTitle.after(postMeta);

    const sections = [...postTitle.parentElement.children]
      .filter(element => (element.tagName === "H2" || element.tagName === "H3") && element.id);
    const sidebar = document.createElement("aside");
    sidebar.className = "post-sidebar";

    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "contents";
    const content = document.createElement("div");
    content.className = "post-sidebar-content";

    const writingLink = document.createElement("a");
    writingLink.className = "post-sidebar-writing";
    writingLink.href = "/writing/index.html";
    writingLink.textContent = "← all writing";
    content.append(writingLink);

    if (sections.length) {
      const heading = document.createElement("h2");
      heading.textContent = "on this page";
      const list = document.createElement("ol");
      for (const section of sections) {
        const item = document.createElement("li");
        if (section.tagName === "H3") item.className = "post-sidebar-subsection";
        const link = document.createElement("a");
        link.href = `#${section.id}`;
        link.textContent = section.textContent.trim();
        item.append(link);
        list.append(item);
      }
      content.append(heading, list);
    }

    const topicHeading = document.createElement("h2");
    topicHeading.textContent = "topics";
    const topics = document.createElement("div");
    topics.className = "post-sidebar-tags";

    fetch("/writing/index.html")
      .then(response => response.ok ? response.text() : Promise.reject())
      .then(html => {
        const index = new DOMParser().parseFromString(html, "text/html");
        const preview = [...index.querySelectorAll(".livedocs-post-preview")]
          .find(article => {
            const link = article.querySelector("h3 a");
            return link && new URL(link.getAttribute("href"), `${location.origin}/writing/index.html`).pathname === location.pathname;
          });
        const tags = preview?.querySelector(".livedocs-post-tags")?.textContent
          .split(",").map(tag => tag.trim()).filter(Boolean) ?? [];
        if (!tags.length) return;
        for (const tag of tags) {
          const link = document.createElement("a");
          link.href = `/blog/tags/${encodeURIComponent(tag)}.html`;
          link.textContent = tag;
          topics.append(link);
        }
        content.append(topicHeading, topics);
      })
      .catch(() => {});

    details.append(summary, content);
    sidebar.append(details);
    postMeta.after(sidebar);

    const desktopSidebar = matchMedia("(min-width: 78rem)");
    const syncSidebar = () => { details.open = desktopSidebar.matches; };
    syncSidebar();
    desktopSidebar.addEventListener("change", syncSidebar);
  }

  addPrompt();
});

// A shell prompt above each page title, e.g. "~/projects $ ls".
function addPrompt() {
  const path = location.pathname;
  const tag = /^\/blog\/tags\/([^/]+)\.html$/.exec(path)?.[1];
  const post = /^\/blog\/([^/]+)\/(?:index\.html)?$/.exec(path)?.[1];

  let prompt;
  if (path === "/about.html") prompt = ["~", "cat about.md"];
  else if (path.startsWith("/writing/")) prompt = ["~/writing", "ls -t"];
  else if (path === "/projects.html") prompt = ["~/projects", "ls"];
  else if (tag) prompt = ["~/writing", `grep -l "#${decodeURIComponent(tag)}" *.md`];
  else if (post && post !== "tags") prompt = ["~/writing", `cat ${post}.md`];
  if (!prompt) return;

  const title = document.querySelector(
    ".editorial-header h1, .livedocs-blog > h1, .drawer-content main > div > h1");
  if (!title) return;

  const line = document.createElement("p");
  line.className = "term-prompt";
  line.setAttribute("aria-hidden", "true");

  const dir = document.createElement("span");
  dir.className = "term-path";
  dir.textContent = prompt[0];

  const sigil = document.createElement("span");
  sigil.className = "term-sigil";
  sigil.textContent = "$";

  const cursor = document.createElement("span");
  cursor.className = "term-cursor";

  line.append(dir, " ", sigil, ` ${prompt[1]}`, cursor);
  title.before(line);
}
