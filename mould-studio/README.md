# Mouldlab

Open Mouldlab.html directly in a modern browser, or serve the contents of dist as a static website. The preview uses WebGL 2 when available. If WebGL is disabled, it renders on the CPU without shadows. Large models may rotate more slowly in this mode. There is no backend. Input files are processed by a local browser worker. The interactive example is a simplified Cloud holder for faster startup.

## Use

1. Upload one closed, consistently oriented STL in millimetres. Keep the model upright with its underside facing down. Mouldlab compares 12 split directions and applies the one that needs the least widening at the seams.
2. Select the silicone and shell thicknesses. For an upward-facing recess, enable Centre insert to save silicone. Engrave volumes adds material estimates to the right shell. The alignment symbols print with either setting.
3. Inspect the release map, the cutaway at several depths and the inverted casting opening. Click a colour key to hide or show a part. Check your printer's build limits and overhangs in a slicer.
4. Choose **Save STL** for the keyed master alone, **STL ZIP** for the full set with Assembly.txt or **Download 3MF** for a Bambu Studio project. The 3MF includes the master by default. Switch off **Include master in 3MF** to reprint just the mould parts. The project includes the required number of clips. It uses the Bambu Lab A1 0.4 mm nozzle, Generic PLA and a textured PEI plate with 0.20 mm layers, four walls, five top and bottom layers and 15% gyroid infill. Supports are off. The app assigns parts to plates with a 6 mm edge margin. It leaves large parts at full scale and offers only STL export if they do not fit.
5. Dry-fit one clip first, align the parts as described below, secure the shell to its plate, check the sealing surfaces and test for leaks before mixing silicone.

## Keyed master and alignment

Mouldlab adds 5 mm below the original body on every upload. Start with the finished design to avoid stacking feet. Dimensions include the added foot. The input file stays unchanged. The pad follows the largest underside contact area. On a rounded base it joins a low section of the body. Check the joint and overhangs in Section view, especially for models with multiple contact points.

Point the V notch towards the star. Dry-fit the foot in the matching plate recess before gluing. The notch stops at the top of the 0.8 mm recess, which has 0.2 mm clearance per side. The remaining 4.2 mm forms a continuous, unnotched casting opening. The concrete estimate includes that extension when filled flush.

Match the stars at one end and the crescents at the other on the plate, both shell halves and the optional insert. Each mark is engraved 0.6 mm deep on the outside. The preview darkens these recesses for visibility. Match them again when replacing the insert before casting.

## Centre insert

The plug follows the inner outline and taper of the uploaded STL. Mouldlab samples the central opening at different heights, leaves room for the selected silicone thickness and checks the gap against the mesh. Each lower section stays within the opening above it for straight removal. A narrow lip can therefore leave extra silicone underneath. The dimensions beside the switch give the plug's maximum width and depth, excluding the crossbar.

The recess must surround the vertical centre line. The plug needs at least 5 mm of radius in every direction and 3 mm of usable depth. Side openings, deep folds and recesses away from the centre may be skipped. Check the fit in Section view.

## Slim liner

Enabled by default on narrow feet that flare out near the base. This keeps the printable outside profile and fills some of the unused space around the foot with printed plastic. The lip follows the main silicone target. Under the flare, the local clearance target is 75% of the selected thickness, bounded between 5 mm and the selected thickness. For settings below 5 mm the target stays at the selected thickness. Check Section view, especially for asymmetric parts. The switch restores the original cavity when turned off. This improves access for peeling but does not change the required stretch over the widest part of the casting.

## Scope

The generator samples horizontal bands and estimates rounded convex clearance envelopes. It bridges recesses, widens at the split and limits outward slope. Thicknesses are targets. The result always uses two rigid halves. Silicone fills any space left around the optional insert. A single flat supporting foot works best. Check support on both ends for tall or asymmetric shapes.

The release map classifies local face slopes relative to a straight pull. It cannot certify demouldability or predict elasticity, trapped air, or a suitable slit for a loop. The open top is the fill port. Additional vents, cuts and multipart liners are not generated. Net volumes assume a brim fill with the selected insert in place, if enabled. Allow extra for mixing waste. The design has been checked digitally only.

## Development

Use Node 24 and run npm ci. npm run dev starts Vite, npm test exercises the geometry, and npm run offline builds both dist and the self-contained HTML. The offline bundler targets the pinned build toolchain. Test after dependency changes.

Geometry tests cover automatic rotation, the keyed seat, recessed symbols, closed solids, mating clearances, STL and 3MF exports, and slope warnings. Run node test.mjs followed by an STL path to test another master. The optional second argument is a .zip or .3mf output path. The tests request an insert wherever it fits.
