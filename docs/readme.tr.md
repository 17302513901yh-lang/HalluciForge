<p align="center"><a href="https://laaielichter.github.io/HalluciForge/"><img src="https://laaielichter.github.io/HalluciForge/og.png" width="840" alt="Bir ajanın raporu; yanlış ifadeler kırmızıyla işaretlenmiş: bir operatörü değiştiren refactor, var olmayan bir Python fonksiyonu, kaldırılmış bir test ve adı yanlış yazılmış bir paket"></a></p>

<h1 align="center">HalluciForge</h1>

<p align="center"><b>Ajanının uydurduğunu yakala. İcat etmeye değeni sakla.</b></p>

<p align="center">
<a href="https://www.npmjs.com/package/halluciforge"><img src="https://img.shields.io/npm/v/halluciforge?color=0a5ab8&label=npm" alt="npm'deki sürüm"></a>
<a href="https://github.com/laaielichter/HalluciForge/actions/workflows/ci.yml"><img src="https://github.com/laaielichter/HalluciForge/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
<img src="https://img.shields.io/badge/dependencies-0-0a5ab8" alt="Bağımlılık yok">
<a href="../LICENSE"><img src="https://img.shields.io/badge/license-MIT-0a5ab8" alt="MIT lisansı"></a>
</p>

<p align="center"><a href="../README.md">English</a> · <b>Türkçe</b></p>

<p align="center"><a href="https://laaielichter.github.io/HalluciForge/">Web sitesi</a> · <a href="agents.md">Ajanını ayarla</a> · <a href="guide.md">Rehber</a> · <a href="benchmarks.md">Ölçümler</a> · <a href="competition.md">Karşılaştırma</a> · <a href="https://github.com/laaielichter/HalluciForge/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22">İlk katkı için kolay işler</a></p>

> Bu sayfa, 0.9.0 sürümündeki [README](../README.md) dosyasının ilk bölümünün çevirisidir. Bağlantı verilen sayfalar İngilizcedir.

Ajanın işin bittiğini söylüyor. Ama testler hiç çalışmamış, çağırdığı fonksiyon yok ve bir test ortadan kaybolmuş. HalluciForge değişikliği, günlüğü ve kütüphaneleri okur, doğru çıkmayan her ifadeyi işaretler.

- **Her ajan için.** Kabuk (shell) kullanabilen her ajan onu çalıştırabilir. Claude Code, Codex, Gemini CLI, Qwen Code, Cursor, VS Code ve GitHub Actions için hazır gelir.
- **Kendi bilgisayarında.** Model yok, anahtar yok, hesap yok. Kodunu asla çalıştırmaz ve yalnızca `--online` ile internete çıkar.
- **Ölçülmüş.** Bilerek yerleştirilmiş 2.378 yalanın %94,2'sini, dürüst raporların ise %2,5'ini engelledi. [Nasıl ölçüldü ve hâlâ neler gözden kaçıyor](../README.md#how-well-it-works).

## Başlangıç

**Kabuğu olan her ajan için tek komut.** Node.js 22 veya daha yeni bir sürümle, bir git klasöründe çalıştır. MCP yok, hesap yok, ayarlanacak bir şey yok:

```sh
npx -y halluciforge check --report draft.md       # or --report - for standard input, and --json for agents
```

```text
WRONG    "Refactored `limit` with no behaviour change."
         The code was not only reworded: "<" became "<=" in src/calc.py.
WRONG    src/calc.py:14
         `shlex` has no `escape` (Python 3.13.18).
WRONG    tests/test_calc.py
         The diff removes 1 test (test_limit) and adds 0, and the report does not say so.
OK       "Added a function `quote`."
```

Değişikliği git ile okur ve raporla karşılaştırır: Python, JavaScript ve TypeScript'te var olmayan adlar ve import'lar, hiç yazılmamış fonksiyonlar ve dosyalar, davranışı değiştiren bir "refactor", zayıflatılmış veya çıkarılmış testler. Kodun asla çalıştırılmaz. `--online` ile, eklenen paketleri npm, PyPI, crates.io, RubyGems veya Packagist'te de arar. [Bütün seçenekler ve GitHub Action](agents.md#the-shortest-way-one-command).

**Gerçekten neyin çalıştığını denetle.** [Yapay verilerle hazırlanmış örnek oturumu](https://raw.githubusercontent.com/laaielichter/HalluciForge/main/examples/session.json) `session.json` adıyla kaydet, o klasörde bir terminal aç ve oturumu kendi raporuyla karşılaştır:

```sh
npx halluciforge audit session.json
```

Claude Code, Codex, Gemini CLI ve Qwen Code günlükleriyle de çalışır. Bu örnekte, kayıtlarla çelişen iki iddia (başarısız testler ve eskimiş derleme), kanıtlanmamış bir push ve bilerek verilmiş bir çıkış kodu (1) bildirilir. İlk çalıştırmada paket indirilebilir; denetimin kendisi model veya API anahtarı olmadan bilgisayarında çalışır.

Claude Code için bir beceri (skill), araçlar ve her son mesajda bir denetim:

```text
/plugin install halluciforge --marketplace laaielichter/halluciforge
```

**Aynı denetim Codex, Gemini CLI ve Qwen Code'da.** Günlükte bir hata görünürken ajan bütün testlerin geçtiğini söylerse ya da değişiklikte olmayan bir fonksiyonun adını verirse, iş düzeltmesi için ajana bir kez geri gönderilir. Ayarları yazdır ve adı verilen dosyaya yapıştır:

```sh
npx halluciforge hook setup codex      # or gemini-cli, qwen-code, claude-code
```

Dört programın hepsiyle, [model yerine sabit bir cevap kullanılarak](agents.md#the-check-on-the-final-message) denendi.

Başka bir MCP istemcisi kullanıyorsan bu depoyu klonla ve `node /path/to/HalluciForge/src/cli.mjs mcp --tools essential` komutunu başlat. [Codex, Cursor, VS Code, Gemini CLI ve MCP'siz ajanlar için kurulum](agents.md).

HalluciForge [npm](https://www.npmjs.com/package/halluciforge?activeTab=versions) üzerindedir. [68 aracı](tools.md) vardır, ama bir ajanın yalnızca üçünü görmesi yeterlidir: `--tools compact` ile diğerlerini düz cümleyle sorarak bulur. Bu, 30.000 yerine yaklaşık 1.700 token harcar.

---

Devamı İngilizce README'de: [neleri denetler](../README.md#what-it-checks), [bir uydurmayla ne yapar](../README.md#what-it-does-with-an-invention) ve [ne kadar iyi çalışır](../README.md#how-well-it-works).
