# Reports stay in the visitor's browser

The public test bench has no accounts and no database: reports live in browser storage, with JSON export and import. Testing a controller needs no server, and this way there is no personal data to protect. The price is that a browser may erase its storage and that a report does not follow its owner to another device, which is why the export exists.
