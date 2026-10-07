import test from "node:test";
import assert from "node:assert/strict";
import { improveReport, reportAiProvider } from "../server/ai.mjs";

const draft = {
  completed: "Установлены 2 м ограждения.",
  personnel: "Работали 4 человека.",
  equipment: "Не указано.",
  problems: "Не хватает кабеля.",
  risks: ["Возможна задержка электромонтажа."],
  recommendations: ["Проверить остаток кабеля."],
  missing_fields: ["Погода"],
  summary: "Установлены 2 м ограждения. Для электромонтажа нужен кабель.",
  suggested_request: "Кабель",
  workers: 4,
  work_zone: null,
  weather: null,
  equipment_used: null,
  materials: "Кабель",
  journal: {
    description: "Установлены 2 м ограждения.",
    unit: "м",
    quantity: 2,
    crew: "4 человека",
    materials: "Кабель",
    supervisor: "",
    inspection_notes: "",
  },
};

function withProvider(provider, key, run) {
  const names = [
    "AI_PROVIDER",
    "DEEPSEEK_API_KEY",
    "OPENAI_API_KEY",
    "DEEPSEEK_MODEL",
  ];
  const old = Object.fromEntries(
    names.map((name) => [name, process.env[name]]),
  );
  process.env.AI_PROVIDER = provider;
  delete process.env.DEEPSEEK_API_KEY;
  delete process.env.OPENAI_API_KEY;
  if (provider === "deepseek") {
    process.env.DEEPSEEK_API_KEY = key;
    process.env.DEEPSEEK_MODEL = "deepseek-flash";
  } else if (provider === "openai") {
    process.env.OPENAI_API_KEY = key;
  }
  return Promise.resolve()
    .then(run)
    .finally(() => {
      for (const name of names)
        if (old[name] === undefined) delete process.env[name];
        else process.env[name] = old[name];
    });
}

test("explicit provider needs its own key; local rules can be selected intentionally", () => {
  assert.equal(
    reportAiProvider({ AI_PROVIDER: "local_rules", DEEPSEEK_API_KEY: "x" }),
    "local_rules",
  );
  assert.equal(reportAiProvider({ DEEPSEEK_API_KEY: "x" }), "deepseek");
  assert.equal(reportAiProvider({ OPENAI_API_KEY: "x" }), "openai");
  assert.throws(
    () => reportAiProvider({ AI_PROVIDER: "deepseek" }),
    /DEEPSEEK_API_KEY/,
  );
  assert.throws(
    () => reportAiProvider({ AI_PROVIDER: "unsupported" }),
    /AI_PROVIDER/,
  );
});

test("DeepSeek receives only sample report context and returns a validated, distinct summary", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    return new Response(
      JSON.stringify({
        status: "completed",
        output: [
          {
            type: "message",
            content: [{ type: "output_text", text: JSON.stringify(draft) }],
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });
  await withProvider("deepseek", "example-test-key", async () => {
    const raw =
      "На объекте установлено 2 м ограждения; для электромонтажа не хватает кабеля.";
    const result = await improveReport(raw, {
      workers: 4,
      equipment: "",
      weather: "",
    });
    assert.equal(result.provider, "deepseek");
    assert.equal(result.result.summary, draft.summary);
    assert.notEqual(result.result.summary, raw);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://api.deepseek.com/responses");
    assert.equal(
      calls[0].options.headers.Authorization,
      "Bearer example-test-key",
    );
    const body = JSON.parse(calls[0].options.body);
    assert.equal(body.model, "deepseek-flash");
    assert.equal(body.text.format.type, "json_schema");
    assert.equal(body.text.format.name, "site_report");
    assert.equal(body.text.format.schema.type, "object");
    assert.equal(body.store, undefined);
    assert.match(body.instructions, /summary.*concise/i);
    assert.deepEqual(JSON.parse(body.input), {
      raw_text: raw,
      context: { workers: 4, equipment: "", weather: "" },
    });
  });
});

test("provider failure and invalid drafts never become a generated report", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("{", { status: 503 }),
  );
  await withProvider("deepseek", "example-test-key", async () => {
    await assert.rejects(improveReport("Данные за сегодня.", {}), {
      status: 502,
    });
  });
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        JSON.stringify({
          status: "completed",
          output: [
            {
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify({ summary: "Only one field" }),
                },
              ],
            },
          ],
        }),
        { status: 200 },
      ),
  );
  await withProvider("deepseek", "example-test-key", async () => {
    await assert.rejects(improveReport("Данные за сегодня.", {}), {
      status: 502,
    });
  });
});

test("existing OpenAI provider still uses its structured Responses request", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    return new Response(
      JSON.stringify({
        output: [
          { content: [{ type: "output_text", text: JSON.stringify(draft) }] },
        ],
      }),
      { status: 200 },
    );
  });
  await withProvider("openai", "example-test-key", async () => {
    const result = await improveReport("Проверены работы на объекте.", {});
    assert.equal(result.provider, "openai");
    assert.equal(result.result.summary, draft.summary);
    assert.equal(calls[0].url, "https://api.openai.com/v1/responses");
    const body = JSON.parse(calls[0].options.body);
    assert.equal(body.store, false);
    assert.equal(body.text.format.strict, true);
  });
});
