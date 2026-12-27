# hindraj123.github.io

Hindraj Mali's portfolio, laid out as a chip layout tool. Press Enter and a small
C function compiles down to RISC-V machine code, which assembles into the name.
Then the tool opens: sections are cells in the hierarchy, the canvas shows a real
chip that can be dragged and zoomed, and its layers switch on and off.

Plain HTML, CSS and JavaScript with no build step. Open `index.html` to run it.

- `index.html`: page content
- `script.js`: `STAGES` (the compiler output), the animation, the chip camera and the menus
- `style.css`: layout and colours
- `assets/`: the blog picture and the chip layers

To add a project, add a block in `#pick` and an article with an id like `p-name` in
`index.html`.

The compiler output is from
`clang --target=riscv32 -march=rv32im -mabi=ilp32 -O2`, with IR attributes trimmed.

The background is real: the `chip-*.webp` layers are drawn from
the GDSII of the Lunar Lander processing element (`asic/pe` in `lunar_landar_fpga`),
made with LibreLane in SkyWater 130 nm. Colours are changed to match the site.
