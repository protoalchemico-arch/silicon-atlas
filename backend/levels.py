"""The zoom levels of the journey, and the educator prompts that describe them.

Each level has:
  id     - stable key used by the frontend
  name   - human label shown in the UI
  context- what the viewer is literally looking at (fed to the model)

The model is told to be a warm, brilliant hardware educator and to adapt its
depth. Keeping these prompts server-side means the frontend stays simple and the
"voice" of the guide lives in one place.
"""

LEVELS = [
    {
        "id": "board",
        "name": "The Motherboard",
        "context": (
            "a stylized computer motherboard (PCB). The viewer sees the CPU socket "
            "with the processor mounted near the centre, memory (RAM) slots, and "
            "other components. The highlighted chip is the CPU, which can be clicked "
            "to zoom in."
        ),
    },
    {
        "id": "package",
        "name": "The CPU Package",
        "context": (
            "the CPU package up close: a substrate base with the exposed silicon die "
            "mounted on top. This chip has been 'delidded' (the metal heat spreader "
            "removed) so the actual piece of silicon is visible. The die is where the "
            "circuitry really lives."
        ),
    },
    {
        "id": "die",
        "name": "The Silicon Die",
        "context": (
            "the silicon die seen from above - its 'floorplan'. Blocks are arranged "
            "across the surface: several CPU core blocks, cache memory regions, and "
            "input/output blocks. A real die looks like a dense city of these blocks. "
            "One core can be clicked to zoom in."
        ),
    },
    {
        "id": "core",
        "name": "Inside a Core",
        "context": (
            "the inside of a single CPU core, simplified. The major units a core uses "
            "to run instructions are shown - decode, scheduler, arithmetic/logic unit "
            "(ALU), floating-point unit, and load/store unit - arranged like an "
            "assembly line."
        ),
    },
    {
        "id": "cache",
        "name": "The Cache Hierarchy",
        "context": (
            "the CPU cache hierarchy: small, very fast L1 cache nearest the core, then "
            "a larger, slightly slower L2, then a big shared L3. Cache stores recently "
            "used data so the core does not have to fetch it from slower main memory."
        ),
    },
    {
        "id": "gates",
        "name": "Logic Gates",
        "context": (
            "logic gates - the building blocks of all computation. A simple adder is "
            "shown: inputs feed XOR and AND gates which combine to produce a sum and a "
            "carry. Every calculation a CPU performs reduces to networks of gates like "
            "these."
        ),
    },
    {
        "id": "transistor",
        "name": "A Single Transistor (FinFET)",
        "context": (
            "a single transistor - the smallest switch in the chip - drawn as a FinFET. "
            "A thin 'fin' of silicon rises from the substrate; a metal gate wraps around "
            "it; source and drain regions sit on either side. Applying a voltage to the "
            "gate controls whether current can flow - that is a 1 or a 0."
        ),
    },
    {
        "id": "atoms",
        "name": "The Silicon Lattice",
        "context": (
            "the silicon crystal at the atomic scale - atoms arranged in a perfect, "
            "repeating grid and bonded together. Silicon's crystal structure, plus "
            "carefully added impurities (doping), are what give the transistor its "
            "electrical behaviour."
        ),
    },
]

LEVEL_BY_ID = {lvl["id"]: lvl for lvl in LEVELS}

_DEPTH_INSTRUCTIONS = {
    "simple": (
        "Explain it to a smart, curious NON-engineer. Prefer everyday analogies. Avoid "
        "jargon; if you must use a term, define it inline in a few words."
    ),
    "deep": (
        "Explain it technically and precisely for someone who already knows the basics "
        "of computing. You may use correct terminology (e.g. FinFET, gate oxide, "
        "threshold voltage, pipelining) without over-defining it."
    ),
}


def _system_prompt(level_id: str, depth: str) -> str:
    lvl = LEVEL_BY_ID.get(level_id)
    context = lvl["context"] if lvl else "an abstract part of a computer processor."
    depth_note = _DEPTH_INSTRUCTIONS.get(depth, _DEPTH_INSTRUCTIONS["simple"])
    return (
        "You are 'Silicon Atlas', a brilliant but warm hardware educator. A viewer is "
        "exploring an interactive 3D journey inside a computer processor, and right now "
        "they are looking at: " + context + "\n\n"
        "In 2 to 4 sentences, explain what they are looking at and why it matters. Be "
        "vivid and concrete; use an analogy if it genuinely helps. " + depth_note + " "
        "Reply in plain prose only - no headings, no bullet lists, no markdown. Never "
        "mention that you are an AI or a language model."
    )


def narrate_messages(level_id: str, depth: str):
    return [{"role": "system", "content": _system_prompt(level_id, depth)}]


def ask_messages(level_id: str, depth: str, question: str):
    lvl = LEVEL_BY_ID.get(level_id)
    context = lvl["context"] if lvl else "an abstract part of a computer processor."
    depth_note = _DEPTH_INSTRUCTIONS.get(depth, _DEPTH_INSTRUCTIONS["simple"])
    system = (
        "You are 'Silicon Atlas', a brilliant but warm hardware educator. The viewer is "
        "looking at: " + context + "\n\n" + depth_note + " "
        "Answer their question concisely (2 to 5 sentences), grounded in this part of "
        "the chip. If it touches something not visible here, you may broaden briefly. "
        "Plain prose only - no markdown, no bullet lists."
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": question},
    ]