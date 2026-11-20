// ==UserScript==
// @name         Seedpool avatars for The Lounge
// @namespace    https://github.com/fHori/thelounge-theme-discord
// @version      0.1.0
// @description  Shows Seedpool profile pictures in The Lounge, fetched with your own Seedpool login. Throttled and cached.
// @author       fHori
// @match        *://*/*
// @connect      seedpool.org
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// @noframes
// ==/UserScript==

/*
 * How it works
 * - Runs only on pages that are The Lounge (checks the DOM, exits immediately elsewhere).
 * - Looks up avatars only for people who speak in your Seedpool network's channels, and for
 *   nicks you WHOIS. Never for whole member lists. Already-cached avatars show everywhere.
 * - Fetches https://seedpool.org/authenticated-images/user-avatars/<nick> through the userscript
 *   manager, so your own Seedpool login is used. At most 5 requests per minute.
 * - Caches results in this browser (IndexedDB) long term: a cached avatar is re-checked at most
 *   every 30 days, and only when that person shows up again (If-Modified-Since, so an unchanged
 *   avatar costs a tiny 304). "No avatar" is remembered for 7 days.
 * - Publishes each avatar as one CSS rule that sets --tl-avatar on that nick's .user elements,
 *   scoped to the Seedpool network's channels. Themes (e.g. the Discord theme) use it as the
 *   avatar image and fall back to their own look when it's missing.
 *
 * Settings (userscript menu): which network names count as Seedpool (default: any network whose
 * name contains "seedpool"), and clearing the cache.
 */

(() => {
	"use strict";

	// --- Only run on The Lounge ---
	if (!document.getElementById("viewport") || !document.getElementById("theme") || !document.getElementById("sidebar")) {
		return;
	}

	const AVATAR_URL = (nick) => `https://seedpool.org/authenticated-images/user-avatars/${encodeURIComponent(nick)}`;
	// Be gentle with Seedpool: at most 5 requests a minute, and cache for as long as possible.
	const RATE_MS = 12000; // one request every 12 s = 5 per minute
	const REFRESH_MS = 30 * 24 * 3600 * 1000; // re-check a cached avatar at most every 30 days
	const NEGATIVE_MS = 7 * 24 * 3600 * 1000; // remember "no avatar" for 7 days
	const LOGIN_PAUSE_MS = 30 * 60 * 1000; // not logged in: pause this long
	const MAX_BYTES = 1024 * 1024;
	const LOW_PRIORITY_MAX_AGE_MS = 60 * 60 * 1000; // drop speaker lookups still waiting after an hour
	const MAX_QUEUE = 100; // never queue more than this many lookups
	const log = (...a) => console.info("[seedpool-avatars]", ...a);

	const settings = {
		get networks() {
			return GM_getValue("networks", "seedpool");
		},
		set networks(v) {
			GM_setValue("networks", v);
		},
	};

	const isSeedpoolNetwork = (name) => {
		const patterns = String(settings.networks).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
		const n = String(name || "").toLowerCase();
		return patterns.some((p) => n.includes(p));
	};

	// --- Cache (IndexedDB on this Lounge origin) ---
	const db = new Promise((resolve, reject) => {
		const req = indexedDB.open("seedpool-avatars", 1);
		req.onupgradeneeded = () => req.result.createObjectStore("avatars", {keyPath: "nick"});
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
	const tx = async (mode, fn) => {
		const d = await db;
		return new Promise((resolve, reject) => {
			const t = d.transaction("avatars", mode);
			const r = fn(t.objectStore("avatars"));
			t.oncomplete = () => resolve(r && r.result);
			t.onerror = () => reject(t.error);
		});
	};
	const cacheGet = (nick) => tx("readonly", (s) => s.get(nick));
	const cachePut = (entry) => tx("readwrite", (s) => s.put(entry));
	const cacheAll = () => tx("readonly", (s) => s.getAll());
	const cacheClear = () => tx("readwrite", (s) => s.clear());

	// nick (lowercase) -> data URL, for nicks that have an avatar
	const avatars = new Map();

	// --- Which chat views belong to Seedpool networks ---
	let seedpoolViews = [];
	const computeSeedpoolViews = () => {
		const ids = [];
		for (const net of document.querySelectorAll("#sidebar .network")) {
			const lobby = net.querySelector('.channel-list-item[data-type="lobby"]');
			if (!lobby || !isSeedpoolNetwork(lobby.dataset.name)) {
				continue;
			}
			for (const item of net.querySelectorAll(".channel-list-item[aria-controls]")) {
				const id = item.getAttribute("aria-controls").replace(/^#/, "");
				if (/^chan-\d+$/.test(id)) {
					ids.push(id);
				}
			}
		}
		return ids;
	};

	// --- One stylesheet with a rule per nick ---
	const style = document.createElement("style");
	style.id = "seedpool-avatars";
	document.head.appendChild(style);
	const cssString = (s) => s.replace(/["\\\n\r]/g, (c) => "\\" + c.charCodeAt(0).toString(16) + " ");
	let renderQueued = false;
	const render = () => {
		if (renderQueued) {
			return;
		}
		renderQueued = true;
		requestAnimationFrame(() => {
			renderQueued = false;
			if (!seedpoolViews.length || !avatars.size) {
				style.textContent = "";
				return;
			}
			const scope = `:is(${seedpoolViews.map((id) => "#" + id).join(",")})`;
			let css = "";
			for (const [nick, url] of avatars) {
				css += `${scope} .user[data-name="${cssString(nick)}" i]{--tl-avatar:url("${url}")}\n`;
			}
			style.textContent = css;
		});
	};

	// --- Throttled, prioritised fetch queue ---
	const queue = new Map(); // nick -> {priority, queuedAt}
	const inFlight = new Set();
	let pausedUntil = 0;
	let backoffMs = 0;
	let loginWarned = false;

	const enqueue = async (rawNick, priority) => {
		const nick = String(rawNick || "").trim();
		if (!nick || nick.length > 64) {
			return;
		}
		const key = nick.toLowerCase();
		if (inFlight.has(key)) {
			return;
		}
		const entry = await cacheGet(key);
		const now = Date.now();
		if (entry) {
			const fresh = entry.dataUrl ? now - entry.fetchedAt < REFRESH_MS : now - entry.fetchedAt < NEGATIVE_MS;
			if (fresh) {
				return;
			}
		}
		const existing = queue.get(key);
		if (!existing && queue.size >= MAX_QUEUE && priority === 0) {
			return;
		}
		if (!existing || priority > existing.priority) {
			queue.set(key, {nick, priority, queuedAt: now});
		}
	};

	const next = () => {
		const now = Date.now();
		let best = null;
		for (const [key, item] of queue) {
			if (item.priority === 0 && now - item.queuedAt > LOW_PRIORITY_MAX_AGE_MS) {
				queue.delete(key);
				continue;
			}
			if (!best || item.priority > best.priority || (item.priority === best.priority && item.queuedAt < best.queuedAt)) {
				best = item;
			}
		}
		return best;
	};

	const blobToDataUrl = (blob) =>
		new Promise((resolve, reject) => {
			const r = new FileReader();
			r.onload = () => resolve(r.result);
			r.onerror = () => reject(r.error);
			r.readAsDataURL(blob);
		});

	const fetchAvatar = (item, cached) =>
		new Promise((resolve) => {
			const headers = {};
			if (cached && cached.dataUrl && cached.lastModified) {
				headers["If-Modified-Since"] = cached.lastModified;
			}
			GM_xmlhttpRequest({
				method: "GET",
				url: AVATAR_URL(item.nick),
				headers,
				responseType: "blob",
				timeout: 20000,
				onload: (res) => resolve(res),
				onerror: () => resolve({status: 0}),
				ontimeout: () => resolve({status: 0}),
			});
		});

	const header = (res, name) => {
		const m = new RegExp("^" + name + ":\\s*(.*)$", "im").exec(res.responseHeaders || "");
		return m ? m[1].trim() : "";
	};

	const work = async () => {
		const now = Date.now();
		if (now < pausedUntil) {
			return;
		}
		const item = next();
		if (!item) {
			return;
		}
		const key = item.nick.toLowerCase();
		queue.delete(key);
		inFlight.add(key);
		try {
			const cached = await cacheGet(key);
			const res = await fetchAvatar(item, cached);
			const finalUrl = res.finalUrl || "";
			const type = header(res, "content-type");

			if (res.status === 304 && cached) {
				await cachePut({...cached, fetchedAt: Date.now()});
				backoffMs = 0;
			} else if (/\/login(\b|$)/.test(finalUrl) || (res.status === 200 && /text\/html/.test(type))) {
				// Redirected to the login page: not logged in to Seedpool in this browser
				pausedUntil = Date.now() + LOGIN_PAUSE_MS;
				queue.set(key, item);
				if (!loginWarned) {
					loginWarned = true;
					log("Not logged in to seedpool.org in this browser; pausing avatar lookups for 30 minutes.");
				}
			} else if (res.status === 200 && /^image\//.test(type) && !/svg/.test(type) && res.response && res.response.size <= MAX_BYTES) {
				const dataUrl = await blobToDataUrl(res.response);
				await cachePut({nick: key, dataUrl, lastModified: header(res, "last-modified"), fetchedAt: Date.now()});
				avatars.set(key, dataUrl);
				render();
				backoffMs = 0;
				loginWarned = false;
			} else if (res.status === 404 || (res.status === 200 && !/^image\//.test(type))) {
				await cachePut({nick: key, dataUrl: null, fetchedAt: Date.now()});
				backoffMs = 0;
			} else if (res.status === 429 || res.status >= 500 || res.status === 0) {
				const retry = parseInt(header(res, "retry-after"), 10);
				backoffMs = Math.min(Math.max(backoffMs * 2, 5000), 15 * 60 * 1000);
				pausedUntil = Date.now() + (retry > 0 ? retry * 1000 : backoffMs);
				queue.set(key, item);
			} else {
				await cachePut({nick: key, dataUrl: null, fetchedAt: Date.now()});
			}
		} catch (e) {
			log("lookup failed for", item.nick, e);
		} finally {
			inFlight.delete(key);
		}
	};
	setInterval(work, RATE_MS);

	// --- Who to look up ---
	const isInSeedpoolView = (el) => {
		const view = el.closest(".chat-view");
		return !!view && seedpoolViews.includes(view.id);
	};

	const scan = (root) => {
		// People who speak (message authors), low priority
		for (const u of root.querySelectorAll(".msg .from .user[data-name]")) {
			if (isInSeedpoolView(u)) {
				enqueue(u.dataset.name, 0);
			}
		}
		// WHOIS results, high priority
		for (const m of root.querySelectorAll('.msg[data-type="whois"] .user[data-name]')) {
			if (isInSeedpoolView(m)) {
				enqueue(m.dataset.name, 1);
			}
		}
	};

	// Clicking a nick (opens its menu/profile): high priority
	document.addEventListener(
		"click",
		(e) => {
			const u = e.target instanceof Element ? e.target.closest(".user[data-name]") : null;
			if (u && isInSeedpoolView(u)) {
				enqueue(u.dataset.name, 1);
			}
		},
		true
	);

	const refreshViews = () => {
		const ids = computeSeedpoolViews();
		if (ids.join() !== seedpoolViews.join()) {
			seedpoolViews = ids;
			render();
		}
	};

	let scanQueued = false;
	const observer = new MutationObserver(() => {
		if (scanQueued) {
			return;
		}
		scanQueued = true;
		setTimeout(() => {
			scanQueued = false;
			refreshViews();
			const active = document.querySelector("#chat .chat-view.active") || document.getElementById("chat");
			if (active) {
				scan(active);
			}
		}, 300);
	});

	// --- Menu ---
	GM_registerMenuCommand("Seedpool network names…", () => {
		const v = prompt("Network names that are Seedpool (comma separated, partial match):", settings.networks);
		if (v !== null) {
			settings.networks = v;
			refreshViews();
		}
	});
	GM_registerMenuCommand("Clear avatar cache", async () => {
		await cacheClear();
		avatars.clear();
		render();
		log("cache cleared");
	});

	// --- Start ---
	(async () => {
		for (const e of await cacheAll()) {
			if (e.dataUrl) {
				avatars.set(e.nick, e.dataUrl);
			}
		}
		refreshViews();
		render();
		observer.observe(document.getElementById("app") || document.body, {childList: true, subtree: true});
		const chat = document.getElementById("chat");
		if (chat) {
			scan(chat);
		}
		log(`ready: ${avatars.size} cached avatars, networks matching "${settings.networks}"`);
	})();
})();
