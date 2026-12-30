# Peddakotla Sudarshan: portfolio

Live at https://peddakotlasudarshan20.github.io/

A static site with a real-time 3D scene (Three.js) of Mount Fuji, a red sun and three shrine gates in the sea. Scrolling sails through the gates, and clicking the water makes ripples and sends up petals. Slower devices get a lighter version of the scene automatically.

- `index.html`: all the content
- `css/style.css`: styles and colours
- `js/main.js`: menu, project screen, quick answers, contact form
- `src/scene.js`: the 3D scene. It is bundled into `js/scene.js`
- `assets/`: resume, fonts and project screenshots

To view it, open `index.html` in a browser. A build is needed only after changing `src/scene.js`:

```
npm install
npm run build
```

To replace the resume, overwrite `assets/Peddakotla_Sudarshan_Resume.pdf` and keep the file name.

The contact form sends through EmailJS. The service, template and public key are at the top of `js/main.js`.
