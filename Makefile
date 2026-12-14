# Makefile do ARA 455 Turno — quadro de plantão local em TypeScript.
# Node 22+ com type stripping nativo: sem build, sem dependências.

.PHONY: build test demo grafico serve clean

build:
	./bin/ara455 --version

test:
	node --test tests/*.test.ts

demo:
	./bin/ara455 demo

grafico:
	./bin/ara455 grafico > assets/grafico.svg

serve:
	./bin/ara455 serve

clean:
	rm -rf node_modules dist
