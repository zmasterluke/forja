"""Extrai da distribuição pública do pacote npm taco-br-mcp (MIT) só os campos usados pelo app.
Dados: TACO 4a ed. (NEPA/UNICAMP, 2011) e POF 2008-2009 (IBGE). Uso: python3 -I build-taco.py server.js saida.json"""
import json, re, sys

src = open(sys.argv[1], encoding="utf-8").read()

def literal(name):
    i = src.index("var %s = {" % name) + len("var %s = " % name)
    out, depth = [], 0
    while True:
        c = src[i]
        if c in "\"'":
            j = i + 1
            while src[j] != c:
                j += 2 if src[j] == "\\" else 1
            body = src[i + 1:j]
            if c == "'":
                body = body.replace("\\'", "'").replace('"', '\\"')
            body = re.sub(r"\\x([0-9A-Fa-f]{2})", r"\\u00\1", body)
            out.append('"' + body + '"')
            i = j + 1
            continue
        m = re.match(r"[A-Za-z_]\w*(?=\s*:)", src[i:i + 60])
        if m:
            out.append('"%s"' % m.group())
            i += m.end()
            continue
        out.append(c)
        i += 1
        if c in "{[":
            depth += 1
        elif c in "}]":
            depth -= 1
            if depth == 0:
                return json.loads(re.sub(r"(?<=[\[,: ])\.(\d)", r"0.\1", "".join(out)))

foods, house = literal("foods_default")["foods"], literal("household_default")["foods"]
measures = {h["taco_id"]: [[m["measure"], m["grams"]] for m in h["measures"]] for h in house}
val = lambda v: 0 if isinstance(v, dict) else v
rows = []
for f in foods:
    n = f["nutrients"]
    if val(n["energy_kcal"]) is None:
        continue
    rows.append([f["id"], f["name"], f["category"], *(val(n[k]) for k in ("energy_kcal", "protein_g", "carbohydrate_g", "lipids_g")), measures.get(f["id"], [])])
with open(sys.argv[2], "w", encoding="utf-8") as fh:
    fh.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n")
print(len(foods), len(rows))
