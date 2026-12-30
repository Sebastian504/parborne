# Built-in routes

GPX files or route files (`*.json`) in this folder are processed at build time with the same code as the in-app import and shipped with the page (FR-11.12). Only add files you own or may redistribute.

A file's name gives the route its id. If you rename a file, add the old id to `RENAMED_ROUTES` in `src/routeLibrary.ts`, so favorites, recent routes, and coach links keep working.

`Short test.json` and `Long test.json` are the courses of the calibration races (FR-38): a steady 3.8 % climb, served with the other routes but left out of their index (`src/courses.ts`). Changing them changes the course, so that the server refuses recordings of the old one. Files in sub-folders are not built.
