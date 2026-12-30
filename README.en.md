# Video Work Study: time study from video

**Measure work steps on a video, get normal and standard time, and export to Excel. Runs in the browser or on Windows. No account; videos and measurements never leave the computer.**

*Türkçe: [README.md](README.md)*

## Three ways to use it

| | |
|---|---|
| **1. Try it** | Open [zaman-etudu.ysfdurak.com](https://zaman-etudu.ysfdurak.com/?lang=en) and choose *See a finished result*: a real bag-labelling video with ready measurements. |
| **2. Run it on your own computer** | Download the ZIP from [Releases](https://github.com/ysfdurak/video-zaman-etudu/releases/latest), extract it and run `VideoZamanEtudu.exe`. It works offline and opens the same study files as the browser version. |
| **3. Set it up for an institution** | [KURULUM.md](KURULUM.md) covers silent installation, Intune, SCCM and GPO (it has an English summary). The browser version is a static folder, so it can also be hosted on a department server. |

![Measuring steps on a real bag-labelling video](docs/ekran/measure-en.webp)

![Result: standard time, observations needed per step, cycle variation](docs/ekran/analysis-en.webp)

<sub>Video: Pexels Licence. The demo has only two cycles on purpose, so the tool reports that more observations are needed.</sub>

## What it covers

- **Time study:** times come from the video position, with a step list that advances by itself, so a missed step can be measured again.
- **Standard time:** pace rating, allowances, takt, outliers and cycle variation. For each step it shows how many observations are still needed (Student-t).
- **Work sampling and line balancing** (Yamazumi), standard work combination sheet, VA / SVA / NVA classes and the 7 wastes.
- **Before and after:** two studies side by side, with both videos.

## Using it in a course

- Students can time the same video separately. The browser version compares two observers and shows where their start and end points differ.
- Every calculation can be exported to Excel and checked by hand.
- Schools may use it free of charge under the licence below.

## How far it has been checked

- The browser and Windows versions must give the same result on 61 calculation cases and 175 t values at every change.
- The methods were compared with published sources. **Not yet done:** a review by a work study specialist, and a test in which two people time the same video independently.

Corrections are welcome: open an [issue](https://github.com/ysfdurak/video-zaman-etudu/issues) or write to contact@ysfdurak.com.

## Related tools

[Duruş: ergonomics from video](https://github.com/ysfdurak/durus-ergonomi/blob/main/README.en.md) · [İvme: suggestions and kaizen](https://github.com/ysfdurak/ivme-oneri-kaizen) · [Destek Merkezi: workforce support](https://github.com/ysfdurak/destek-merkezi) · [Emanet: key-person dependency](https://github.com/ysfdurak/emanet) · [all projects](https://github.com/ysfdurak)

## About

Yusuf Durak, an industrial engineer working in warehouse operations, set the scope and chose the methods. The code was written with AI (Claude) and is covered by automated tests.

[PolyForm Shield 1.0.0](LICENSE.md): free for individuals, schools and companies in their own work. Selling it or offering a competing product needs written permission.
