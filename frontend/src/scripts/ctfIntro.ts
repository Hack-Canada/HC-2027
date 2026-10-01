type Material = "log" | "stick" | "glue";

interface QuestState {
	collected: Set<string>;
	inventory: Record<Material, number>;
	grid: Array<Material | null>;
	rockMoved: boolean;
	crafted: boolean;
	sailed: boolean;
}

// Glue is still a work in progress; flip this on to add it back to the quest.
export const GLUE_ENABLED = false;

const MATERIALS: Material[] = GLUE_ENABLED ? ["log", "stick", "glue"] : ["log", "stick"];
const MATERIAL_LABELS: Record<Material, string> = {
	log: "Log",
	stick: "Stick",
	glue: "Glue",
};
const PADDLE_SHAPE: Array<Material | null> = [
	null, "stick", null,
	null, "stick", null,
	"log", "log", "log",
];
// Glue is not part of the shape: it can sit in any cell the paddle leaves empty.
const TOTAL_MATERIALS = PADDLE_SHAPE.filter(Boolean).length + (GLUE_ENABLED ? 1 : 0);

function rotateGrid<T>(grid: T[]): T[] {
	return grid.map((_, index) => grid[6 + Math.floor(index / 3) - (index % 3) * 3]);
}

function mirrorGrid<T>(grid: T[]): T[] {
	return grid.map((_, index) => grid[index - (index % 3) + 2 - (index % 3)]);
}

// The paddle can be crafted in any rotation or mirrored.
const PADDLE_ORIENTATIONS: Array<Array<Material | null>> = (() => {
	const orientations: Array<Array<Material | null>> = [];
	let shape = PADDLE_SHAPE;
	for (let turn = 0; turn < 4; turn += 1) {
		orientations.push(shape, mirrorGrid(shape));
		shape = rotateGrid(shape);
	}
	return orientations;
})();

function freshState(): QuestState {
	return {
		collected: new Set<string>(),
		inventory: { log: 0, stick: 0, glue: 0 },
		grid: Array<Material | null>(9).fill(null),
		rockMoved: false,
		crafted: false,
		sailed: false,
	};
}

function isMaterial(value: unknown): value is Material {
	return typeof value === "string" && MATERIALS.includes(value as Material);
}

export function setupCtfIntro(): void {
	const root = document.querySelector<HTMLElement>("[data-ctf-intro]");
	if (!root || root.dataset.ctfReady === "true") return;
	root.dataset.ctfReady = "true";

	const collectibleButtons = Array.from(
		root.querySelectorAll<HTMLButtonElement>("[data-ctf-collectible]"),
	);

	const inventoryPanel = document.querySelector<HTMLElement>("[data-ctf-inventory]");
	const inventorySlots = document.querySelector<HTMLElement>("[data-ctf-inventory-slots]");
	const toast = document.querySelector<HTMLElement>("[data-ctf-toast]");
	const paddle = document.querySelector<HTMLElement>("[data-ctf-paddle]");
	const siteHint = document.querySelector<HTMLElement>("[data-ctf-site-hint]");
	const rock = document.querySelector<HTMLButtonElement>("[data-ctf-rock]");
	const craftingTable = document.querySelector<HTMLButtonElement>("[data-ctf-crafting-table]");
	const craftingDialog = document.querySelector<HTMLDialogElement>("[data-ctf-crafting-dialog]");
	const closeCrafting = document.querySelector<HTMLButtonElement>("[data-ctf-close-crafting]");
	const craftInventory = document.querySelector<HTMLElement>("[data-ctf-craft-inventory]");
	const craftStatus = document.querySelector<HTMLElement>("[data-ctf-craft-status]");
	const craftButton = document.querySelector<HTMLButtonElement>("[data-ctf-craft-button]");
	const craftSlots = Array.from(
		document.querySelectorAll<HTMLButtonElement>("[data-ctf-craft-slot]"),
	);
	const boatTarget = document.querySelector<HTMLButtonElement>("[data-ctf-boat-target]");
	const shipwreckedButton = document.querySelector<HTMLButtonElement>("[data-ctf-shipwrecked]");
	const unlockDialog = document.querySelector<HTMLDialogElement>("[data-ctf-unlock-dialog]");
	const closeUnlock = document.querySelector<HTMLButtonElement>("[data-ctf-close-unlock]");
	const boatParts = Array.from(
		document.querySelectorAll<HTMLElement>("[data-ctf-boat-part]"),
	);
	const heroSection = document.querySelector<HTMLElement>("#hero");

	if (
		!inventoryPanel ||
		!inventorySlots ||
		!toast ||
		!paddle ||
		!siteHint ||
		!rock ||
		!craftingTable ||
		!craftingDialog ||
		!closeCrafting ||
		!craftInventory ||
		!craftStatus ||
		!craftButton ||
		craftSlots.length !== 9
	) {
		return;
	}

	const mobileViewport = window.matchMedia("(width <= 700px)");
	mobileViewport.addEventListener("change", () => {
		if (!mobileViewport.matches) return;
		craftingDialog.close();
		unlockDialog?.close();
		window.clearTimeout(toastTimer);
		toast.hidden = true;
	});

	// Quest progress lasts only until the page is refreshed.
	const state = freshState();
	let selectedMaterial: Material | null = null;
	let toastTimer = 0;
	let sailTimer = 0;
	let paddleX = window.innerWidth * 0.5;
	let paddleY = window.innerHeight * 0.45;
	let paddleFrame = 0;

	const reducedMotion = window.matchMedia(
		"(prefers-reduced-motion: reduce)",
	).matches;

	if (boatTarget) {
		boatTarget.classList.add("ctf-hero-action-overlay");
		document.body.append(boatTarget);
	}
	if (shipwreckedButton) {
		shipwreckedButton.classList.add("ctf-hero-action-overlay");
		document.body.append(shipwreckedButton);
	}

	function positionHeroActions(): void {
		if (!heroSection) return;
		const heroRect = heroSection.getBoundingClientRect();
		const pageLeft = window.scrollX + heroRect.left;
		const pageTop = window.scrollY + heroRect.top;

		if (boatTarget) {
			boatTarget.style.left =
				String(pageLeft + heroRect.width * 0.05) + "px";
			boatTarget.style.top =
				String(pageTop + heroRect.height * 0.57) + "px";
			boatTarget.style.width = String(heroRect.width * 0.46) + "px";
			boatTarget.style.height = String(heroRect.height * 0.31) + "px";
		}

		if (shipwreckedButton) {
			shipwreckedButton.style.left =
				String(pageLeft + heroRect.width * 0.1) + "px";
			shipwreckedButton.style.top =
				String(pageTop + heroRect.height * 0.67) + "px";
		}
	}

	positionHeroActions();
	window.addEventListener("resize", positionHeroActions);
	window.addEventListener("load", positionHeroActions, { once: true });

	function makeIcon(type: Material | "paddle"): HTMLSpanElement {
		const wrapper = document.createElement("span");
		wrapper.className = "ctf-generated-icon";

		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		svg.setAttribute(
			"viewBox",
			type === "paddle" ? "0 0 80 80" : "0 0 64 64",
		);
		svg.setAttribute("aria-hidden", "true");

		const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
		use.setAttribute("href", "#ctf-" + type + "-icon");
		svg.append(use);
		wrapper.append(svg);
		return wrapper;
	}

	function addCount(container: HTMLElement, count: number): void {
		const badge = document.createElement("span");
		badge.className = "ctf-item-count";
		badge.textContent = String(count);
		badge.setAttribute("aria-hidden", "true");
		container.append(badge);
	}

	function showToast(message: string, duration = 3000): void {
		window.clearTimeout(toastTimer);
		// Native modal dialogs sit above even the highest page z-index.
		(craftingDialog.open ? craftingDialog : document.body).append(toast);
		toast.textContent = message;
		toast.hidden = false;
		toastTimer = window.setTimeout(() => {
			toast.hidden = true;
		}, duration);
	}

	function isRecipeComplete(): boolean {
		if (state.grid.filter((material) => material === "glue").length !== (GLUE_ENABLED ? 1 : 0)) {
			return false;
		}
		return PADDLE_ORIENTATIONS.some((shape) =>
			shape.every((material, index) =>
				material
					? state.grid[index] === material
					: state.grid[index] === null || state.grid[index] === "glue",
			),
		);
	}

	function renderInventory(): void {
		const hasStarted =
			state.collected.size > 0 || state.crafted || state.sailed;
		inventoryPanel.hidden = !hasStarted;
		inventorySlots.replaceChildren();

		for (let index = 0; index < 6; index += 1) {
			const slot = document.createElement("div");
			slot.className = "ctf-inventory-slot";

			if (state.crafted && !state.sailed && index === 0) {
				slot.append(makeIcon("paddle"));

				slot.title = "Paddle";
			} else if (!state.crafted && index < MATERIALS.length) {
				const material = MATERIALS[index];
				const count = state.inventory[material];
				if (count > 0) {
					slot.append(makeIcon(material));
					addCount(slot, count);
				}
				slot.title = MATERIAL_LABELS[material] + ": " + String(count);
				slot.setAttribute("aria-label", slot.title);
			}

			inventorySlots.append(slot);
		}

	}

	function renderCraftInventory(): void {
		craftInventory.replaceChildren();

		for (const material of MATERIALS) {
			const count = state.inventory[material];
			const source = document.createElement("button");
			source.type = "button";
			source.className = "ctf-craft-source";
			source.dataset.itemType = material;
			source.disabled = count === 0;
			source.draggable = count > 0;
			source.setAttribute(
				"aria-label",
				MATERIAL_LABELS[material] + ", " + String(count) + " available",
			);
			source.setAttribute(
				"aria-pressed",
				String(selectedMaterial === material),
			);
			source.title =
				"Select " + MATERIAL_LABELS[material] + " (" + String(count) + ")";
			source.append(makeIcon(material));
			addCount(source, count);

			source.addEventListener("click", () => {
				selectedMaterial =
					selectedMaterial === material ? null : material;
				renderCraftInventory();
			});

			source.addEventListener("dragstart", (event) => {
				if (!event.dataTransfer || count <= 0) {
					event.preventDefault();
					return;
				}
				event.dataTransfer.effectAllowed = "move";
				event.dataTransfer.setData("text/ctf-item", material);
			});

			craftInventory.append(source);
		}

		for (let index = MATERIALS.length; index < 6; index += 1) {
			const emptySlot = document.createElement("span");
			emptySlot.className = "ctf-craft-empty-slot";
			emptySlot.setAttribute("aria-hidden", "true");
			craftInventory.append(emptySlot);
		}
	}

	function renderCraftGrid(): void {
		craftSlots.forEach((slot, index) => {
			const material = state.grid[index];
			slot.replaceChildren();
			slot.classList.toggle("is-filled", material !== null);
			if (material) {
				slot.append(makeIcon(material));
				slot.setAttribute(
					"aria-label",
					"Crafting slot " +
						String(index + 1) +
						" contains " +
						MATERIAL_LABELS[material] +
						". Select to return it.",
				);
			} else {
				slot.setAttribute(
					"aria-label",
					"Empty crafting slot " + String(index + 1),
				);
			}
		});
	}

	function renderCraftStatus(): void {
		const filledSlots = state.grid.filter(Boolean).length;
		const ready = isRecipeComplete();
		craftButton.disabled = !ready;
		craftButton.classList.toggle("is-ready", ready);
		craftButton.replaceChildren();
		craftButton.setAttribute(
			"aria-label",
			ready ? "Craft paddle" : "No craftable item",
		);
		craftButton.title = ready ? "Craft paddle" : "";

		if (ready) {
			craftButton.append(makeIcon("paddle"));

		}

		if (ready) {
			craftStatus.textContent = "Paddle ready!";
		} else if (state.collected.size < TOTAL_MATERIALS) {
			const remaining = TOTAL_MATERIALS - state.collected.size;
			craftStatus.textContent =
				"Find " +
				String(remaining) +
				(remaining === 1 ? " more item." : " more items.");
		} else if (filledSlots === 0) {
			craftStatus.textContent = "";
		} else {
			craftStatus.textContent = "Try another pattern.";
		}
	}

	function renderCrafting(): void {
		renderCraftInventory();
		renderCraftGrid();
		renderCraftStatus();
	}

	function placeMaterial(index: number, material: Material): void {
		if (state.crafted || state.inventory[material] <= 0) return;

		const existing = state.grid[index];
		if (existing === material) return;
		if (existing) state.inventory[existing] += 1;

		state.inventory[material] -= 1;
		state.grid[index] = material;
		if (state.inventory[material] === 0) selectedMaterial = null;

		renderInventory();
		renderCrafting();
	}

	function returnMaterial(index: number): void {
		const material = state.grid[index];
		if (!material || state.crafted) return;

		state.grid[index] = null;
		state.inventory[material] += 1;
		renderInventory();
		renderCrafting();
	}

	function setRockState(moveFocus = false): void {
		rock.dataset.rockMoved = String(state.rockMoved);
		craftingTable.disabled = !state.rockMoved;
		craftingTable.setAttribute("aria-hidden", String(!state.rockMoved));
		siteHint.textContent = state.rockMoved
			? "The crafting table is uncovered. Open it."
			: "Drag or click the rocks to move them out of the way.";

		if (moveFocus && state.rockMoved) craftingTable.focus();
	}

	function uncoverCraftingTable(moveFocus = false): void {
		if (state.rockMoved) return;
		state.rockMoved = true;
		rock.style.removeProperty("transform");
		rock.style.removeProperty("transition");
		setRockState(moveFocus);
	}

	function setPaddlePosition(): void {
		paddle.style.left = String(paddleX) + "px";
		paddle.style.top = String(paddleY) + "px";
		paddleFrame = 0;
	}

	function setPaddleState(): void {
		const active = state.crafted && !state.sailed;
		paddle.hidden = !active;
		if (boatTarget) boatTarget.hidden = !active;
		if (active) {
			setPaddlePosition();
		}
	}

	function finishSailing(): void {
		for (const part of boatParts) {
			part.classList.remove("ctf-sailing");
			part.classList.add("ctf-sailed-away");
		}
		if (shipwreckedButton) shipwreckedButton.hidden = false;
	}

	function sailAway(): void {
		if (!state.crafted || state.sailed) return;
		state.sailed = true;
		setPaddleState();
		renderInventory();

		for (const part of boatParts) {
			part.classList.remove("ctf-sailed-away");
			part.classList.add("ctf-sailing");
		}

		window.clearTimeout(sailTimer);
		sailTimer = window.setTimeout(
			finishSailing,
			reducedMotion ? 30 : 2350,
		);
	}

	function craftPaddle(): void {
		if (!isRecipeComplete() || state.crafted) return;

		state.crafted = true;
		state.grid = Array<Material | null>(9).fill(null);
		state.inventory = { log: 0, stick: 0, glue: 0 };
		selectedMaterial = null;
		craftingDialog.close();
		renderInventory();
		renderCrafting();
		setPaddleState();
	}

	for (const button of collectibleButtons) {
		const targetSelector = button.dataset.target;
		const itemId = button.dataset.itemId;
		const material = button.dataset.itemType;
		const target = targetSelector
			? document.querySelector<HTMLElement>(targetSelector)
			: null;

		if (!target || !itemId || !isMaterial(material)) {
			button.hidden = true;
			continue;
		}

		target.classList.add("ctf-collectible-host");
		target.append(button);
		button.hidden = state.collected.has(itemId);

		button.addEventListener("click", () => {
			if (state.collected.has(itemId)) return;
			state.collected.add(itemId);
			state.inventory[material] += 1;
			button.classList.add("is-collected");
			window.setTimeout(() => {
				button.hidden = true;
			}, reducedMotion ? 20 : 340);
			renderInventory();
			renderCraftStatus();
		});
	}

	craftSlots.forEach((slot, index) => {
		slot.addEventListener("click", () => {
			if (state.grid[index]) {
				returnMaterial(index);
			} else if (selectedMaterial) {
				placeMaterial(index, selectedMaterial);
			} else {
				showToast("Select a material below, then choose this slot.");
			}
		});

		slot.addEventListener("dragover", (event) => {
			// The payload is protected until drop; only its types are readable here.
			if (state.crafted || !event.dataTransfer?.types.includes("text/ctf-item")) return;
			event.preventDefault();
			if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
			slot.classList.add("is-drop-target");
		});

		slot.addEventListener("dragleave", () => {
			slot.classList.remove("is-drop-target");
		});

		slot.addEventListener("drop", (event) => {
			event.preventDefault();
			slot.classList.remove("is-drop-target");
			const material = event.dataTransfer?.getData("text/ctf-item");
			if (isMaterial(material)) placeMaterial(index, material);
		});
	});

	let rockDrag:
		| {
				pointerId: number;
				startX: number;
				startY: number;
				distance: number;
				scale: number;
		  }
		| null = null;

	rock.addEventListener("pointerdown", (event) => {
		if (state.rockMoved) return;
		if (event.pointerType === "mouse" && event.button !== 0) return;
		event.preventDefault();
		const renderedWidth = rock.getBoundingClientRect().width;
		rockDrag = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			distance: 0,
			scale: renderedWidth > 0 ? renderedWidth / rock.offsetWidth : 1,
		};
		rock.setPointerCapture(event.pointerId);
		rock.style.transition = "none";
	});

	rock.addEventListener("pointermove", (event) => {
		if (!rockDrag || rockDrag.pointerId !== event.pointerId) return;
		const deltaX = event.clientX - rockDrag.startX;
		const deltaY = event.clientY - rockDrag.startY;
		rockDrag.distance = Math.hypot(deltaX, deltaY);
		const localX = deltaX / Math.max(rockDrag.scale, 0.1);
		const localY = deltaY / Math.max(rockDrag.scale, 0.1);
		rock.style.transform =
			"translate3d(" +
			String(localX) +
			"px, " +
			String(localY) +
			"px, 0) rotate(4deg)";
	});

	const finishRockDrag = (event: PointerEvent): void => {
		if (!rockDrag || rockDrag.pointerId !== event.pointerId) return;
		const shouldMove = rockDrag.distance >= 10;
		if (rock.hasPointerCapture(event.pointerId)) {
			rock.releasePointerCapture(event.pointerId);
		}
		rockDrag = null;
		rock.style.removeProperty("transition");
		if (shouldMove) {
			uncoverCraftingTable();
		} else {
			rock.style.removeProperty("transform");
		}
	};

	rock.addEventListener("pointerup", finishRockDrag);
	rock.addEventListener("pointercancel", finishRockDrag);
	rock.addEventListener("click", () => {
		uncoverCraftingTable();
	});
	rock.addEventListener("keydown", (event) => {
		if (event.key !== "Enter" && event.key !== " ") return;
		event.preventDefault();
		uncoverCraftingTable(true);
	});

	const dragHandle = craftingDialog.querySelector<HTMLButtonElement>("[data-ctf-crafting-drag]");
	let panelDrag: { pointerId: number; x: number; y: number; left: number; top: number } | null = null;

	function positionCraftingPanel(left: number, top: number): void {
		const { width, height } = craftingDialog.getBoundingClientRect();
		const x = Math.max(8, Math.min(left, window.innerWidth - width - 8));
		const y = Math.max(8, Math.min(top, window.innerHeight - height - 8));
		craftingDialog.style.left = `${x + width / 2}px`;
		craftingDialog.style.top = `${y + height / 2}px`;
	}

	dragHandle?.addEventListener("pointerdown", (event) => {
		if (event.button !== 0 || !event.isPrimary) return;
		const rect = craftingDialog.getBoundingClientRect();
		panelDrag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
		dragHandle.setPointerCapture(event.pointerId);
	});
	dragHandle?.addEventListener("pointermove", (event) => {
		if (!panelDrag || panelDrag.pointerId !== event.pointerId) return;
		positionCraftingPanel(panelDrag.left + event.clientX - panelDrag.x, panelDrag.top + event.clientY - panelDrag.y);
	});
	const stopPanelDrag = (event: PointerEvent): void => {
		if (panelDrag?.pointerId !== event.pointerId) return;
		panelDrag = null;
		if (dragHandle?.hasPointerCapture(event.pointerId)) dragHandle.releasePointerCapture(event.pointerId);
	};
	dragHandle?.addEventListener("pointerup", stopPanelDrag);
	dragHandle?.addEventListener("pointercancel", stopPanelDrag);
	dragHandle?.addEventListener("lostpointercapture", () => { panelDrag = null; });
	dragHandle?.addEventListener("keydown", (event) => {
		const offsets: Record<string, [number, number]> = {
			ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16],
		};
		const offset = offsets[event.key];
		if (!offset) return;
		event.preventDefault();
		const rect = craftingDialog.getBoundingClientRect();
		positionCraftingPanel(rect.left + offset[0], rect.top + offset[1]);
	});
	window.addEventListener("resize", () => {
		if (!craftingDialog.open) return;
		const rect = craftingDialog.getBoundingClientRect();
		positionCraftingPanel(rect.left, rect.top);
	});
	craftingDialog.addEventListener("close", () => {
		panelDrag = null;
		if (toast.parentElement === craftingDialog) {
			toast.hidden = true;
			document.body.append(toast);
		}
	});

	craftingTable.addEventListener("click", () => {
		if (!state.rockMoved) return;
		if (state.crafted) {
			return;
		}
		renderCrafting();
		craftingDialog.style.removeProperty("left");
		craftingDialog.style.removeProperty("top");
		window.clearTimeout(toastTimer);
		toast.hidden = true;
		craftingDialog.showModal();
	});

	closeCrafting.addEventListener("click", () => craftingDialog.close());
	craftingDialog.addEventListener("click", (event) => {
		if (event.target === craftingDialog) craftingDialog.close();
	});
	craftButton.addEventListener("click", craftPaddle);

	document.addEventListener(
		"pointermove",
		(event) => {
			if (!state.crafted || state.sailed) return;
			paddleX = event.clientX;
			paddleY = event.clientY;
			if (!paddleFrame) {
				paddleFrame = window.requestAnimationFrame(setPaddlePosition);
			}
		},
		{ passive: true },
	);

	boatTarget?.addEventListener("click", sailAway);
	shipwreckedButton?.addEventListener("click", () => {
		unlockDialog?.showModal();
	});
	closeUnlock?.addEventListener("click", () => unlockDialog?.close());
	unlockDialog?.addEventListener("click", (event) => {
		if (event.target === unlockDialog) unlockDialog.close();
	});

	if (state.sailed) {
		for (const part of boatParts) part.classList.add("ctf-sailed-away");
		if (shipwreckedButton) shipwreckedButton.hidden = false;
	}

	setRockState();
	setPaddleState();
	renderInventory();
	renderCrafting();
}
