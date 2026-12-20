Maker logos (optional)

No logos come with the dashboard: they are the manufacturers' trademarks.
To show one next to the car name:

1. Put a PNG here named exactly as LMU names the maker, e.g.
     BMW.png   Porsche.png   Aston Martin.png   Mercedes-AMG.png
   Transparent background, about 48 px high or more.
2. In JavascriptExtensions\pit_wall.js, add the maker to LMU_LOGOS
   with the image's width divided by its height:
     var LMU_LOGOS = {"BMW": 1.0, "Porsche": 0.75};
3. Save and reload the dashboard in SimHub.

Full guide: docs/DASHBOARD.md, section "Maker logos".
