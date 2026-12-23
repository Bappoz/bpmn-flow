---
'@bpmn-flow/core': minor
---

Cada nó guarda em `node.extensions` o que outras ferramentas escreveram em
`bpmn:extensionElements`: tipo, atributos, texto e filhos, como dado simples.
O motor não lê nada disso; quem hospeda o processo pode usar o próprio
vocabulário sem analisar o XML de novo.
