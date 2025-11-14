# GorillaRate

A Bitcoin SV transaction fee model that incentivizes UTXO consolidation by charging fees for UTXO creation and providing credits for UTXO consumption.

## Overview

GorillaRate extends traditional satoshis-per-kilobyte fee models by adding an economic incentive to reduce UTXO set growth. The model calculates fees based on:

1. **Base fee**: Transaction size in bytes × base rate per KB
2. **UTXO growth fee**: Net UTXO set growth × UTXO rate per KB
   - Charges fees for new UTXOs created (outputs with satoshis > 0)
   - Provides credits for UTXOs spent (when source outputs are provided)

The total fee is floored at zero, so excessive UTXO consolidation cannot result in negative fees.

## Implementations

### Go

Located in `go/` directory.

```go
import "github.com/shruggr/gorillarate"

feeModel := &gorillarate.GorillaRate{
    BaseSatoshisPerKB: 1000,
    UTXOSatoshisPerKB: 500,
}

fee, err := feeModel.ComputeFee(tx)
```

### TypeScript

Located in `ts/` directory.

```typescript
import GorillaRate from '@shruggr/gorillarate'

const feeModel = new GorillaRate(1000, 500)
const fee = await feeModel.computeFee(tx)
```

## Fee Calculation

### Base Fee
Calculated the same as standard satoshis-per-kilobyte models:
```
baseFee = ceil(txSizeBytes / 1000 * baseSatoshisPerKB)
```

### UTXO Fee
```
utxoAddedSize = sum of locking script sizes for outputs with satoshis > 0
utxoRemovedSize = sum of locking script sizes from spent UTXOs (if provided)
netUTXOSize = utxoAddedSize - utxoRemovedSize

if netUTXOSize > 0:
    utxoFee = ceil(netUTXOSize / 1000 * utxoSatoshisPerKB)
else if netUTXOSize < 0:
    utxoFee = -ceil(-netUTXOSize / 1000 * utxoSatoshisPerKB)
else:
    utxoFee = 0
```

### Total Fee
```
totalFee = max(0, baseFee + utxoFee)
```

## UTXO Credits

To receive credits for spending UTXOs:

**Go**: Set the `SourceTransaction` or use `SetSourceTxOutput()` on inputs
```go
input.SetSourceTxOutput(&transaction.TransactionOutput{
    Satoshis:      1000,
    LockingScript: lockingScript,
})
```

**TypeScript**: Set the `sourceTransaction` field on inputs
```typescript
input.sourceTransaction = previousTx
```

If source outputs are not provided, no credits are applied (but the transaction will still be valid).

## Examples

### UTXO Consolidation (5 inputs → 1 output)
With a UTXO rate of 500 sats/KB and 25-byte locking scripts:
- Base fee: Based on transaction size
- UTXO fee: `(25 - 125) / 1000 * 500 = -50` sats (credit)
- Result: Lower total fee

### UTXO Expansion (1 input → 5 outputs)
With a UTXO rate of 500 sats/KB and 25-byte locking scripts:
- Base fee: Based on transaction size
- UTXO fee: `(125 - 25) / 1000 * 500 = 50` sats (additional fee)
- Result: Higher total fee

## License

MIT
