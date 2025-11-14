package gorillarate

import (
	"math"

	"github.com/bsv-blockchain/go-sdk/transaction"
	"github.com/bsv-blockchain/go-sdk/util"
)

type GorillaRate struct {
	BaseSatoshisPerKB uint64
	UTXOSatoshisPerKB uint64
}

func (g *GorillaRate) ComputeFee(tx *transaction.Transaction) (uint64, error) {
	size := 4
	size += util.VarInt(len(tx.Inputs)).Length()
	for vin, i := range tx.Inputs {
		size += 40
		if i.UnlockingScript != nil && len(*i.UnlockingScript) > 0 {
			scriptLen := len(*i.UnlockingScript)
			size += util.VarInt(scriptLen).Length() + scriptLen
		} else if i.UnlockingScriptTemplate != nil {
			scriptLen := int(i.UnlockingScriptTemplate.EstimateLength(tx, uint32(vin)))
			size += util.VarInt(scriptLen).Length() + scriptLen
		} else {
			return 0, ErrNoUnlockingScript
		}
	}
	size += util.VarInt(len(tx.Outputs)).Length()
	for _, o := range tx.Outputs {
		size += 8
		size += util.VarInt(len(*o.LockingScript)).Length()
		size += len(*o.LockingScript)
	}
	size += 4

	baseFee := calculateFee(size, g.BaseSatoshisPerKB)

	utxoAddedSize := 0
	for _, o := range tx.Outputs {
		if o.Satoshis > 0 {
			utxoAddedSize += len(*o.LockingScript)
		}
	}

	utxoRemovedSize := 0
	for _, i := range tx.Inputs {
		if script := i.SourceTxScript(); script != nil {
			utxoRemovedSize += len(*script)
		}
	}

	netUTXOSize := utxoAddedSize - utxoRemovedSize
	utxoFee := int64(0)
	if netUTXOSize > 0 {
		utxoFee = int64(calculateFee(netUTXOSize, g.UTXOSatoshisPerKB))
	} else if netUTXOSize < 0 {
		utxoFee = -int64(calculateFee(-netUTXOSize, g.UTXOSatoshisPerKB))
	}

	totalFee := int64(baseFee) + utxoFee
	if totalFee < 0 {
		return 0, nil
	}

	return uint64(totalFee), nil
}

func calculateFee(txSizeBytes int, satoshisPerKB uint64) uint64 {
	return uint64(math.Ceil(float64(txSizeBytes) / 1000 * float64(satoshisPerKB)))
}
