package main

type repository struct {
	Reference   string `json:"reference" parquet:"reference"`
	Description string `json:"description" parquet:"description"`
}

const repositoriesSchema = `{"type":"struct","fields":[
	{"name":"reference","type":"string","nullable":false,"metadata":{}},
	{"name":"description","type":"string","nullable":false,"metadata":{}}
]}`

var initialRepositories = []repository{
	{Reference: "RP0001", Description: "Caixa de plastic grossa, amb tapa rosa i amb la etiqueta"},
	{Reference: "RP0002", Description: "Caixa de plastic mitjana, amb la etiqueta"},
	{Reference: "RP0003", Description: "Caixa de plastic mitjana, amb la etiqueta"},
	{Reference: "RP0004", Description: "Caixa de plastic grossa, amb tapa taronja i amb la etiqueta"},
	{Reference: "RP0005", Description: "Caixa de plastic mitjana tapa blava, amb la etiqueta"},
	{Reference: "RP0006", Description: "Caixa verda grossa de verdures, amb la etiqueta"},
	{Reference: "RP0007", Description: "Caixa verda grossa de verdures, amb la etiqueta"},
	{Reference: "RP0008", Description: "Caixa verda grossa de verdures, amb la etiqueta"},
	{Reference: "RP0009", Description: "Caixa negra mitjana de verdures, amb la etiqueta"},
}

func loadRepositories(path string) ([]repository, error) {
	_, repositories, err := openDeltaTable(path, repositoriesSchema, initialRepositories)
	return repositories, err
}
