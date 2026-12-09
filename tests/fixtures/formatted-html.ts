// Representative selected answer content: semantic HTML with inert ChatGPT wrappers.
export const formattedHTML = `<div data-message-author-role="assistant" class="markdown prose">
<h2>Стабилизация и код</h2><p><strong>Датчик</strong> и <em>регулятор</em>. <a href="https://example.test/guide" target="_blank" rel="noopener">Справочник</a></p>
<ol start="4"><li><p>Проверить питание</p></li><li><p>Измерить угол</p></li></ol>
<table><thead><tr><th colwidth="180" style="text-align: right">Параметр</th><th colwidth="240">Значение</th></tr></thead><tbody><tr><td style="text-align: center; width: 180px">Угол</td><td colwidth="240">10</td></tr></tbody></table>
<pre><code class="language-cpp">if (angle &lt; 0) {\n    motors.forward();\n}</code></pre></div>`;
export const unsupportedHTML = [
  '<ol reversed start="5"><li>Reverse numbering</li></ol>',
  '<ol><li value="8">Explicit item value</li></ol>',
  '<ol type="I"><li>Roman numbering</li></ol>',
  '<pre data-language="cpp"><code>int x;</code></pre>',
  '<a href="https://example.test" target="frame">Frame link</a>',
  '<a href="https://example.test" title="Meaningful tooltip">Link</a>',
  '<table><tr><th scope="row">Caption</th></tr></table>',
  '<p style="font-family: serif">Unsupported styling</p>',
  '<pre><code class="language-unknown-lang">source</code></pre>',
  '<img src="https://example.test/private.png" alt="Image">',
];
