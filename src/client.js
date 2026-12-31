/*
 * Client module of the Discord theme (The Lounge theme client API, version 1).
 *
 * The bits of Discord's layout that aren't just styling, added to core's slots:
 * the + and compass buttons on the server rail, server messages and channel
 * browser buttons by the server name, who you are in the user panel, "N online"
 * under a channel's name, the settings window's close button, the bar with
 * the server's name along the top, and the profile popout when a name is clicked.
 */

export default function setup(api) {
	if (api.version !== 1) {
		console.warn("Discord theme: needs theme API version 1, this is", api.version);
		return;
	}

	const {h, computed, defineComponent, onMounted, onBeforeUnmount, reactive, ref, watch} = api.vue;
	const {actions, view} = api;

	const iconButton = (className, label, onClick, extra = {}) =>
		h("button", {
			type: "button",
			class: className,
			title: label,
			"aria-label": label,
			onClick,
			...extra,
		});

	// The network being looked at, or the one looked at last
	const currentNetwork = () => view.last?.network ?? view.networks[0];

	nickStyles(api);

	// The channel list's width, dragged from its right edge (desktop); kept in
	// this browser. Double-click puts it back.
	const widthKey = "thelounge.discord.sidebarWidth";
	const minWidth = 240;
	const maxWidth = 440;
	const defaultWidth = 303;
	const sidebarWidth = ref(defaultWidth);

	const setSidebarWidth = (width, save) => {
		sidebarWidth.value = Math.round(Math.min(maxWidth, Math.max(minWidth, width)));
		document.documentElement.style.setProperty("--dc-sidebar-user", `${sidebarWidth.value}px`);

		if (save) {
			try {
				localStorage.setItem(widthKey, String(sidebarWidth.value));
			} catch {
				// Private mode: it lasts for this page
			}
		}
	};

	try {
		const saved = Number(localStorage.getItem(widthKey));

		if (saved) {
			setSidebarWidth(saved, false);
		}
	} catch {
		// No storage: the default width
	}

	const SidebarResize = defineComponent({
		name: "DiscordSidebarResize",
		setup() {
			const dragging = ref(false);
			let startX = 0;
			let startWidth = 0;

			const onMove = (e) => setSidebarWidth(startWidth + e.clientX - startX, false);

			const onUp = (e) => {
				dragging.value = false;
				document.documentElement.classList.remove("sidebar-resizing");
				e.target.releasePointerCapture?.(e.pointerId);
				e.target.removeEventListener("pointermove", onMove);
				setSidebarWidth(sidebarWidth.value, true);
			};

			const onDown = (e) => {
				if (e.button !== 0) {
					return;
				}

				e.preventDefault();
				dragging.value = true;
				startX = e.clientX;
				startWidth = sidebarWidth.value;
				document.documentElement.classList.add("sidebar-resizing");
				e.target.setPointerCapture(e.pointerId);
				e.target.addEventListener("pointermove", onMove);
				e.target.addEventListener("pointerup", onUp, {once: true});
				e.target.addEventListener("pointercancel", onUp, {once: true});
			};

			const onKey = (e) => {
				const step = e.shiftKey ? 40 : 10;

				if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
					e.preventDefault();
					setSidebarWidth(sidebarWidth.value + (e.key === "ArrowLeft" ? -step : step), true);
				} else if (e.key === "Home" || e.key === "End") {
					e.preventDefault();
					setSidebarWidth(e.key === "Home" ? minWidth : maxWidth, true);
				}
			};

			return () =>
				h("div", {
					class: ["sidebar-resize", {dragging: dragging.value}],
					role: "separator",
					tabindex: 0,
					"aria-orientation": "vertical",
					"aria-label": "Resize channel list",
					"aria-valuemin": minWidth,
					"aria-valuemax": maxWidth,
					"aria-valuenow": sidebarWidth.value,
					title: "Drag to resize, double-click to reset",
					onPointerdown: onDown,
					onKeydown: onKey,
					onDblclick: () => setSidebarWidth(defaultWidth, true),
				});
		},
	});

	// Along the top on desktop: the server's icon and name, or "Direct Messages"
	// with Home open, and on the right the mentions (Discord's inbox) and help.
	// The stylesheet hides it on phones.
	const titlebar = document.createElement("div");
	titlebar.className = "dc-titlebar";
	titlebar.style.display = "none";

	for (const name of ["home", "icon", "name"]) {
		const part = document.createElement("span");
		part.className = `dc-titlebar-${name}`;
		part.setAttribute("aria-hidden", "true");
		titlebar.append(part);
	}

	const [homeLabel, networkIcon, networkName] = titlebar.children;
	homeLabel.textContent = "Direct Messages";

	const titlebarButtons = document.createElement("div");
	titlebarButtons.className = "dc-titlebar-buttons";

	for (const [name, label, onClick] of [
		// Newer than the first theme API release: without it, @ stays in the header
		actions.toggleMentions && ["inbox", "Recent mentions", () => actions.toggleMentions()],
		["help", "Help", () => actions.navigate("Help")],
	].filter(Boolean)) {
		const button = document.createElement("button");
		button.type = "button";
		button.className = `dc-titlebar-${name}`;
		button.title = label;
		button.setAttribute("aria-label", label);
		button.addEventListener("click", onClick);
		titlebarButtons.append(button);
	}

	titlebar.append(titlebarButtons);
	document.body.append(titlebar);

	// 2027.1.0-rc.1 has no homeOpen: a direct message being open is close to it
	const homeOpen = () => view.homeOpen ?? view.last?.channel.type === "query";

	watch(
		homeOpen,
		(open) => {
			titlebar.classList.toggle("dc-home-open", open);
		},
		{immediate: true}
	);

	// Without updateAvailable (rc.1), the user panel's help button tells of updates
	if ("updateAvailable" in view) {
		const help = titlebarButtons.querySelector(".dc-titlebar-help");
		titlebar.classList.add("dc-tells-updates");

		watch(
			() => view.updateAvailable,
			(available) => {
				const label = available ? "Help (update available)" : "Help";
				help.classList.toggle("notified", available);
				help.title = label;
				help.setAttribute("aria-label", label);
			},
			{immediate: true}
		);
	}

	watch(
		() => [currentNetwork()?.uuid ?? "", currentNetwork()?.name ?? ""],
		([uuid, name]) => {
			titlebar.dataset.network = uuid;
			// The initial, as on the rail, for a network without an icon
			networkIcon.textContent = ([...name.trim()][0] ?? "").toUpperCase();
			networkName.textContent = name;
		},
		{immediate: true}
	);

	// Server rail: add a network, discover channels
	api.slots.register(
		"sidebar.rail.end",
		defineComponent({
			name: "DiscordRailActions",
			setup() {
				return () =>
					h("div", {class: "rail-actions"}, [
						iconButton("rail-action rail-add-network", "Add a network", () =>
							actions.navigate("Connect")
						),
						api.feature("discover")
							? iconButton("rail-action rail-browse", "Discover channels", () =>
									actions.navigate("Discover")
								)
							: null,
						h(SidebarResize),
					]);
			},
		})
	);

	// Right of the server name: server messages (the lobby), browse channels
	api.slots.register(
		"network.header",
		defineComponent({
			name: "DiscordServerHeaderButtons",
			props: {network: {type: Object, required: true}},
			setup(props) {
				const lobbyButton = ref(null);

				// Core hides a collapsed network's channels, and the rail has no arrow to show
				// them again. Its button is there once the network has channels.
				const expand = () =>
					lobbyButton.value
						?.closest(".network.collapsed")
						?.querySelector("button.collapse-network")
						?.click();

				onMounted(expand);
				watch(() => props.network.channels.length, expand, {flush: "post"});

				return () => [
					iconButton(
						"network-lobby-open",
						`Server messages of ${props.network.name}`,
						() => actions.openChannel(props.network.lobby.id),
						{
							ref: lobbyButton,
							class: [
								"network-lobby-open",
								{
									active:
										view.active?.channel.id === props.network.lobby.id,
								},
							],
						}
					),
					iconButton("network-browse", `Browse channels on ${props.network.name}`, () =>
						actions.browseChannels(props.network.uuid)
					),
				];
			},
		})
	);

	// User panel: your picture, the Lounge account's name and the network, with a connection dot
	api.slots.register(
		"footer.start",
		defineComponent({
			name: "DiscordUserPanel",
			setup() {
				return () => {
					const network = currentNetwork();

					if (!network) {
						return null;
					}

					const connected = network.connected;
					// None in public mode, or from a Lounge that doesn't tell
					const name = view.username || network.nick;
					const where =
						name === network.nick ? network.name : `${network.nick} · ${network.name}`;
					const picture = api.avatars.style(network.uuid, network.nick);

					return h(
						"div",
						{
							class: "footer-identity",
							"data-status": connected ? "online" : "offline",
							title: `${network.nick} on ${network.name}`,
						},
						[
							h("span", {
								class: "user footer-avatar",
								"data-name": network.nick,
								style: picture?.["--tl-avatar"]
									? picture
									: api.avatars.style(undefined, name),
								"aria-hidden": "true",
							}),
							h("span", {class: "footer-names"}, [
								h("span", {class: "footer-nick"}, name),
								h(
									"span",
									{class: "footer-status"},
									connected ? where : `${network.name} · disconnected`
								),
							]),
						]
					);
				};
			},
		})
	);

	// Under a channel's name (phones): "● 9 online", opens the member list
	api.slots.register(
		"chat.header.title",
		defineComponent({
			name: "DiscordOnlineCount",
			props: {
				network: {type: Object, required: true},
				channel: {type: Object, required: true},
			},
			setup(props) {
				return () =>
					props.channel.type === "channel"
						? h(
								"button",
								{
									type: "button",
									class: "title-online",
									"aria-label": `${props.channel.onlineCount} online, show the member list`,
									onClick: actions.toggleUserlist,
								},
								`${props.channel.onlineCount} online`
							)
						: null;
			},
		})
	);

	// Settings, Help and Connect / Edit network are modals over the app: × / Esc back to the conversation
	for (const [slot, label] of [
		["settings.top", "Close settings"],
		["help.top", "Close help"],
		["connect.top", "Close"],
	]) {
		api.slots.register(
			slot,
			defineComponent({
				name: "DiscordWindowClose",
				setup() {
					// Esc in "Find a setting" clears the search first. Core empties the box
					// before this listener runs, so look at it on the way down.
					let clearingSearch = false;
					const onKeyCapture = (e) => {
						clearingSearch = Boolean(e.target?.closest?.(".settings-search") && e.target.value);
					};
					const onKey = (e) => {
						if (e.key === "Escape" && !e.defaultPrevented && !clearingSearch) {
							actions.backToConversation();
						}
					};

					// A click beside the window closes it. The press counts too, so
					// selecting text and letting go out there doesn't.
					let pressedBeside = false;
					const isBeside = (e) => Boolean(e.target?.matches?.("#settings, #help"));
					const onPress = (e) => {
						pressedBeside = e.button === 0 && isBeside(e);
					};
					const onClick = (e) => {
						if (pressedBeside && isBeside(e)) {
							actions.backToConversation();
						}
					};

					onMounted(() => {
						document.addEventListener("keydown", onKeyCapture, true);
						document.addEventListener("keydown", onKey);
						document.addEventListener("mousedown", onPress);
						document.addEventListener("click", onClick);
					});
					onBeforeUnmount(() => {
						document.removeEventListener("keydown", onKeyCapture, true);
						document.removeEventListener("keydown", onKey);
						document.removeEventListener("mousedown", onPress);
						document.removeEventListener("click", onClick);
					});

					return () =>
						h("button", {
							type: "button",
							class: "window-close",
							"aria-label": label,
							onClick: actions.backToConversation,
						});
				},
			})
		);
	}

	// Profile popout: a left-click on a name shows who they are next to it,
	// tinted with their avatar's colour; right-click still opens the menu
	{
		const popout = reactive({nick: null, channelId: null, anchor: null});
		const close = () => Object.assign(popout, {nick: null, channelId: null, anchor: null});

		api.hooks.register("nick.click", ({element, nick, channel}) => {
			if (!channel) {
				return false;
			}

			if (popout.nick?.toLowerCase() === nick.toLowerCase() && popout.channelId === channel.id) {
				close();
			} else {
				const {top, left, right} = element.getBoundingClientRect();
				Object.assign(popout, {
					nick,
					channelId: channel.id,
					anchor: {top, left, right},
				});
			}

			return true;
		});

		api.slots.register(
			"chat.overlay",
			defineComponent({
				name: "DiscordProfilePopout",
				props: {
					network: {type: Object, required: true},
					channel: {type: Object, required: true},
				},
				setup(props) {
					const element = ref(null);
					const text = ref("");
					const size = ref({width: 300, height: 0});
					const open = computed(() => !!popout.nick && popout.channelId === props.channel.id);

					// Left of the name when it's on the right half (the member list),
					// else right of it; moved up to stay on screen
					const position = computed(() => {
						const {anchor} = popout;

						if (!anchor) {
							return {};
						}

						const {width, height} = size.value;
						const left =
							anchor.left > window.innerWidth / 2 ? anchor.left - width - 16 : anchor.right + 16;
						const top = Math.min(anchor.top, window.innerHeight - height - 8);
						return {
							left: `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`,
							top: `${Math.max(8, top)}px`,
						};
					});

					const observer = new ResizeObserver(([entry]) => {
						// Not getBoundingClientRect(): it's smaller while the popout scales in
						const {offsetWidth: width, offsetHeight: height} = entry.target;
						size.value = {width, height};
					});

					// A press outside closes it; one on the name is left to its click,
					// which toggles it
					const onPointerDown = (e) => {
						const target = e.target;

						if (
							element.value?.contains(target) ||
							target?.closest?.("#context-menu-container") ||
							(target?.closest?.(".user[data-name]")?.dataset.name || "").toLowerCase() ===
								popout.nick?.toLowerCase()
						) {
							return;
						}

						close();
					};

					const onKey = (e) => {
						if (e.key === "Escape") {
							close();
						}
					};

					watch(element, (el, old) => {
						if (old) {
							observer.unobserve(old);
						}

						if (el) {
							observer.observe(el);
						}
					});

					watch(open, (isOpen) => {
						text.value = "";
						const method = isOpen ? "addEventListener" : "removeEventListener";
						document[method]("pointerdown", onPointerDown, true);
						document[method]("keydown", onKey);
						window[method]("resize", close);
					});

					watch(() => props.channel.id, close);

					onBeforeUnmount(() => {
						observer.disconnect();
						document.removeEventListener("pointerdown", onPointerDown, true);
						document.removeEventListener("keydown", onKey);
						window.removeEventListener("resize", close);
					});

					const send = (e) => {
						e.preventDefault();
						actions.openConversation(props.network.uuid, popout.nick, text.value);
						close();
					};

					return () => {
						if (!open.value) {
							return null;
						}

						const nick = popout.nick;

						return h(
							"div",
							{
								ref: element,
								class: "profile-popout",
								role: "dialog",
								"aria-label": `Profile of ${nick}`,
								style: position.value,
							},
							[
								// The member row stays lit while its popout is open (its colour stays:
								// fallback avatars are filled with it)
								h(
									"style",
									`#chat .userlist .user[data-name="${CSS.escape(nick)}" i]{background:var(--dc-mod-selected)}`
								),
								h(
									api.components.ProfileCard,
									{channel: props.channel, nick},
									() =>
										h("form", {class: "profile-popout-message", onSubmit: send}, [
											h("input", {
												class: "input",
												type: "text",
												placeholder: `Message @${nick}`,
												"aria-label": `Message ${nick}`,
												maxlength: 2000,
												value: text.value,
												onInput: (e) => (text.value = e.target.value),
											}),
										])
								),
							]
						);
					};
				},
			})
		);
	}

	// Server icons: an image per network on the rail. Uploaded ones are kept in
	// the theme's storage ("icon:<uuid>"); with the Site icons option, networks
	// without one show their website's icon ("siteicon:<uuid>") when available.
	// Images are cropped to a 128px square here, so they stay small.
	{
		const iconSize = 128;
		const siteOption = "data-theme-server-site-icons";
		const siteIconsOn = () => document.documentElement.getAttribute(siteOption) === "true";

		const hasOpaqueCorners = (image, w, h) => {
			try {
				const probe = document.createElement("canvas");
				probe.width = w;
				probe.height = h;
				const ctx = probe.getContext("2d");
				ctx.drawImage(image, 0, 0, w, h);
				const corners = [
					[0, 0],
					[w - 1, 0],
					[0, h - 1],
					[w - 1, h - 1],
				];
				return corners.every(([x, y]) => ctx.getImageData(x, y, 1, 1).data[3] > 200);
			} catch {
				return false;
			}
		};

		// Square icon: uploads are cropped to fill it; site icons (logos, often not
		// square) are fitted whole and centred with some room around them
		const squareImage = (src, fit = "cover") =>
			new Promise((resolve) => {
				const image = new Image();
				image.onload = () => {
					const w = image.naturalWidth || iconSize;
					const h = image.naturalHeight || iconSize;
					const canvas = document.createElement("canvas");
					canvas.width = iconSize;
					canvas.height = iconSize;
					const ctx = canvas.getContext("2d");
					ctx.imageSmoothingQuality = "high";

					// A logo with its own background fills the square like an upload
					if (fit === "contain" && hasOpaqueCorners(image, w, h)) {
						fit = "cover";
					}

					if (fit === "contain") {
						const scale = (iconSize * 0.7) / Math.max(w, h);
						const dw = w * scale;
						const dh = h * scale;
						ctx.drawImage(image, (iconSize - dw) / 2, (iconSize - dh) / 2, dw, dh);
					} else {
						const side = Math.min(w, h);
						ctx.drawImage(
							image,
							(w - side) / 2,
							(h - side) / 2,
							side,
							side,
							0,
							0,
							iconSize,
							iconSize
						);
					}

					const webp = canvas.toDataURL("image/webp", 0.9);
					resolve(webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png"));
				};
				image.onerror = () => resolve(null);
				image.src = src;
			});

		const iconFor = (uuid) => {
			const all = api.storage.all();
			return {
				own: all[`icon:${uuid}`] || null,
				site: all[`siteicon:${uuid}`] || null,
			};
		};

		// Site icons not fetched yet, for networks without their own
		const asked = new Set();

		const fetchSiteIcons = () => {
			if (!siteIconsOn()) {
				return;
			}

			for (const network of view.networks) {
				const key = `siteicon:${network.uuid}`;

				if (asked.has(network.uuid) || api.storage.get(key) || iconFor(network.uuid).own) {
					continue;
				}

				asked.add(network.uuid);
				api.networks.favicon(network.uuid).then(async (dataUrl) => {
					const square = dataUrl ? await squareImage(dataUrl, "contain") : null;
					// A lookup can be temporarily unavailable. Retry on a later page load.
					if (square) {
						api.storage.set(key, square);
					}
				});
			}
		};

		const style = document.createElement("style");
		style.id = "dc-server-icons";
		document.head.appendChild(style);

		const cssUrl = (url) => `url("${url.replace(/["\\\n]/g, "")}")`;

		watch(
			() => {
				let css = "";

				for (const {uuid} of view.networks) {
					const {own, site} = iconFor(uuid);
					const url = own || site;

					if (url) {
						const id = CSS.escape(uuid);
						const at = `[data-theme-network-lobby="${id}"]`;
						const scope = own ? "" : `html[${siteOption}="true"] `;
						const icon = "[data-theme-lobby-icon]";
						const label = "[data-theme-lobby-name]";
						css += `${scope}${at} ${icon}{background-image:${cssUrl(url)}}${scope}${at} ${label}{visibility:hidden}\n`;
						css += `${scope}.dc-titlebar[data-network="${id}"] .dc-titlebar-icon{background-image:${cssUrl(url)};font-size:0}\n`;
					}
				}

				return css;
			},
			(css) => {
				style.textContent = css;
				fetchSiteIcons();
			},
			{immediate: true}
		);

		watch(
			() =>
				view.networks
					.map(({uuid}) => uuid)
					.join(" "),
			fetchSiteIcons
		);

		// The option is an attribute on <html>: fetch when it's turned on
		new MutationObserver(fetchSiteIcons).observe(document.documentElement, {
			attributes: true,
			attributeFilter: [siteOption],
		});

		api.networkPages.register(
			"discord",
			"Discord",
			defineComponent({
				name: "DiscordNetworkPage",
				props: {network: {type: Object, default: null}},
				setup(props) {
					const busy = ref(false);
					const error = ref("");
					const icon = computed(() => (props.network ? iconFor(props.network.uuid) : {}));
					const shown = computed(
						() => icon.value.own || (siteIconsOn() && icon.value.site) || null
					);

					const save = async (key, value) => {
						busy.value = true;
						error.value = "";

						try {
							const result = await api.storage.set(key, value);

							if (result?.ok === false) {
								error.value =
									result.error === "invalid-or-over-quota"
										? "The icon exceeds this server’s storage limits."
										: "The server didn’t confirm the change. Try again.";
								return false;
							}

							return true;
						} finally {
							busy.value = false;
						}
					};

					const upload = async (e) => {
						const file = e.target.files?.[0];
						const id = props.network?.uuid;
						e.target.value = "";

						if (!file || !id) {
							return;
						}

						error.value = "";
						busy.value = true;
						try {
							const data = await new Promise((resolve, reject) => {
								const reader = new FileReader();
								reader.onload = () => resolve(reader.result);
								reader.onerror = reject;
								reader.readAsDataURL(file);
							});
							const square = await squareImage(data);

							if (square) {
								await save(`icon:${id}`, square);
							} else {
								error.value = "That file isn't an image this browser can read.";
							}
						} catch {
							error.value = "The image couldn't be read or saved.";
						} finally {
							busy.value = false;
						}
					};

					const remove = () => save(`icon:${props.network.uuid}`, null);

					// "" | "busy" | "done" | "none", shown on the button for a moment
					const fetching = ref("");
					const fetchLabels = {busy: "Fetching…", done: "Updated", none: "No icon found"};
					let fetchCount = 0;
					let fetchTimer;

					const resetFetch = () => {
						clearTimeout(fetchTimer);
						fetchCount++;
						fetching.value = "";
					};

					const refetch = async () => {
						const id = props.network.uuid;
						resetFetch();
						const count = fetchCount;
						fetching.value = "busy";
						error.value = "";
						// Seen to be busy, even when the answer comes at once
						const [square] = await Promise.all([
							api.networks
								.favicon(id, {refresh: true})
								.then((dataUrl) => (dataUrl ? squareImage(dataUrl, "contain") : null))
								.catch(() => null),
							new Promise((resolve) => setTimeout(resolve, 600)),
						]);

						// The icon it had stays until there is a new one
						const saved = !square || (await save(`siteicon:${id}`, square));

						if (count === fetchCount) {
							fetching.value = !saved ? "" : square ? "done" : "none";
							fetchTimer = setTimeout(resetFetch, 2500);
						}
					};

					watch(() => props.network?.uuid, resetFetch);
					onBeforeUnmount(resetFetch);

					return () =>
						props.network
							? h("div", {class: "dc-network-page"}, [
									h("div", {class: "connect-row dc-server-icon-row"}, [
										h(
											"span",
											{
												class: ["dc-server-icon-preview", {empty: !shown.value}],
												style: shown.value ? {backgroundImage: `url("${shown.value}")`} : {},
												"aria-hidden": "true",
											},
											shown.value ? "" : (props.network.name || "?").charAt(0).toUpperCase()
										),
										h("div", {class: "dc-server-icon-text"}, [
											h("div", {class: "dc-server-icon-label"}, "Server icon"),
											h(
												"div",
												{class: "dc-server-icon-hint"},
												icon.value.own
													? "Your image"
													: shown.value
														? "The website's icon"
														: "The first letter of the name"
											),
											error.value ? h("div", {class: "dc-server-icon-error"}, error.value) : null,
										]),
										h("div", {class: "dc-server-icon-actions"}, [
											h("label", {class: ["btn btn-small", {disabled: busy.value}]}, [
												busy.value ? "Reading…" : "Upload image",
												h("input", {
													type: "file",
													accept: "image/*",
													hidden: true,
													disabled: busy.value,
													onChange: upload,
												}),
											]),
											icon.value.own
												? h(
														"button",
														{
															type: "button",
															class: "btn btn-small",
															onClick: remove,
														},
														"Remove"
													)
												: siteIconsOn()
													? h(
															"button",
															{
																type: "button",
																class: "btn btn-small dc-fetch-icon",
																disabled: fetching.value === "busy" || undefined,
																"data-fetch": fetching.value || undefined,
																"aria-live": "polite",
																onClick: refetch,
															},
															fetchLabels[fetching.value] || "Fetch again"
														)
													: null,
										]),
									]),
								])
							: null;
				},
			})
		);
	}
}

// Custom stylesheets can give people an icon: .user[data-name="…"]::before {content: "…"},
// often with !important. That's where this theme draws the picture, so the icon goes before
// the name instead. Read from a hidden .user, as an imported stylesheet's rules can't be.
//
// The same for a name's colour, which direct messages (not .user) need for the circle.
function nickStyles({view, vue}) {
	const customCss = "#user-specified-css, style[data-network-css]";
	// Elements that are a picture, not a name
	const pictures =
		":is(.msg .from .user, .userlist .user, .profile-avatar, .details-member-avatar, .details-link-avatar, .quick-switcher-icon, .footer-avatar)";
	const known = new Map();

	// Core's class for a name's colour
	const colorClass = (name) => {
		let sum = 0;

		for (let i = 0; i < name.length; i++) {
			sum += name.charCodeAt(i);
		}

		return `color-${1 + (sum % 32)}`;
	};

	const directMessages = () =>
		view.networks.flatMap(({channels}) =>
			channels.filter(({type}) => type === "query").map(({name}) => name)
		);

	const style = document.createElement("style");
	style.id = "dc-nick-styles";
	document.head.append(style);

	// Outside <body>, which is watched below
	const probes = document.createElement("div");
	probes.setAttribute("aria-hidden", "true");
	probes.style.cssText = "position:fixed;width:0;height:0;overflow:hidden;visibility:hidden";
	document.documentElement.append(probes);

	const lookUp = (names) => {
		const list = names.map((name) => {
			const probe = document.createElement("span");
			probe.className = `user ${colorClass(name)}`;
			probe.dataset.name = name;
			return probe;
		});
		probes.replaceChildren(...list);

		for (const probe of list) {
			const {content} = getComputedStyle(probe, "::before");
			known.set(probe.dataset.name, {
				// Text only: not none, normal or an image
				icon: /^"(?:[^"\\]|\\.)+"$/.test(content) ? content : null,
				color: getComputedStyle(probe).color,
			});
		}

		probes.replaceChildren();

		const direct = new Set(directMessages());
		let css = "";

		for (const [name, {icon, color}] of known) {
			const named = `[data-name="${CSS.escape(name)}"]`;

			if (icon) {
				css += `#chat :is(.msg .from .user, .userlist .user, .profile-card)${named}{--dc-nick-icon:${icon}}`;
				css += `:is(#chat, #footer, .quick-switcher) ${pictures}.user${named}::before{content:var(--tl-initials,"")!important}\n`;
			}

			if (direct.has(name)) {
				css += `:is(.channel-list-item, .chat-view .header)${named}{--dc-nick-color:${color}}\n`;
			}
		}

		if (style.textContent !== css) {
			style.textContent = css;
		}
	};

	const addNew = (elements) => {
		const names = new Set();

		for (const {dataset} of elements) {
			if (dataset.name && !known.has(dataset.name)) {
				names.add(dataset.name);
			}
		}

		if (names.size) {
			lookUp([...names]);
		}
	};

	const selector = ".user[data-name]";
	const people = new MutationObserver((changes) => {
		const found = [];

		for (const {type, target, addedNodes} of changes) {
			if (type === "attributes") {
				found.push(target);
				continue;
			}

			for (const node of addedNodes) {
				if (node instanceof Element) {
					if (node.matches(selector)) {
						found.push(node);
					}

					found.push(...node.querySelectorAll(selector));
				}
			}
		}

		addNew(found);
	});

	// Without custom CSS there are only the direct messages to do
	const restart = () => {
		people.disconnect();
		known.clear();
		const names = new Set(directMessages());

		if ([...document.querySelectorAll(customCss)].some((el) => el.textContent.trim())) {
			people.observe(document.body, {
				subtree: true,
				childList: true,
				attributeFilter: ["data-name"],
			});

			for (const {dataset} of document.querySelectorAll(selector)) {
				if (dataset.name) {
					names.add(dataset.name);
				}
			}
		}

		lookUp([...names]);
	};

	// Custom CSS edited, switched with the network or done loading its @imports, or another look
	new MutationObserver((changes) => {
		if (changes.some(({target}) => target !== style && !style.contains(target))) {
			restart();
		}
	}).observe(document.head, {
		subtree: true,
		childList: true,
		characterData: true,
		attributeFilter: ["media"],
	});
	document.addEventListener(
		"load",
		({target}) => {
			if (target.matches?.("head style, head link") && target !== style) {
				restart();
			}
		},
		true
	);
	vue.watch(() => directMessages().join(" "), restart, {immediate: true});
}
