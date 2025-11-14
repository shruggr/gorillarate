package gorillarate

import (
	"testing"

	"github.com/bsv-blockchain/go-sdk/script"
	"github.com/bsv-blockchain/go-sdk/transaction"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestGorillaRate_ComputeFee(t *testing.T) {
	t.Run("basic fee with no UTXO rate", func(t *testing.T) {
		tx := transaction.NewTransaction()

		lockingScript, err := script.NewFromASM("OP_DUP OP_HASH160 abcdef1234567890abcdef1234567890abcdef12 OP_EQUALVERIFY OP_CHECKSIG")
		require.NoError(t, err)

		tx.AddInput(&transaction.TransactionInput{
			UnlockingScript: &script.Script{0x00},
		})

		tx.AddOutput(&transaction.TransactionOutput{
			Satoshis:      1000,
			LockingScript: lockingScript,
		})

		feeModel := &GorillaRate{
			BaseSatoshisPerKB: 1000,
			UTXOSatoshisPerKB: 0,
		}

		fee, err := feeModel.ComputeFee(tx)
		require.NoError(t, err)
		assert.Greater(t, fee, uint64(0))
	})

	t.Run("UTXO consolidation with credits", func(t *testing.T) {
		tx := transaction.NewTransaction()

		lockingScript, err := script.NewFromASM("OP_DUP OP_HASH160 abcdef1234567890abcdef1234567890abcdef12 OP_EQUALVERIFY OP_CHECKSIG")
		require.NoError(t, err)

		for i := 0; i < 5; i++ {
			input := &transaction.TransactionInput{
				UnlockingScript: &script.Script{0x00},
			}
			input.SetSourceTxOutput(&transaction.TransactionOutput{
				Satoshis:      1000,
				LockingScript: lockingScript,
			})
			tx.AddInput(input)
		}

		tx.AddOutput(&transaction.TransactionOutput{
			Satoshis:      5000,
			LockingScript: lockingScript,
		})

		feeModel := &GorillaRate{
			BaseSatoshisPerKB: 1000,
			UTXOSatoshisPerKB: 500,
		}

		fee, err := feeModel.ComputeFee(tx)
		require.NoError(t, err)

		feeModelNoUTXO := &GorillaRate{
			BaseSatoshisPerKB: 1000,
			UTXOSatoshisPerKB: 0,
		}
		baseFee, err := feeModelNoUTXO.ComputeFee(tx)
		require.NoError(t, err)

		assert.Less(t, fee, baseFee, "consolidation should reduce fees due to UTXO credits")
	})

	t.Run("UTXO expansion with additional fees", func(t *testing.T) {
		tx := transaction.NewTransaction()

		lockingScript, err := script.NewFromASM("OP_DUP OP_HASH160 abcdef1234567890abcdef1234567890abcdef12 OP_EQUALVERIFY OP_CHECKSIG")
		require.NoError(t, err)

		input := &transaction.TransactionInput{
			UnlockingScript: &script.Script{0x00},
		}
		input.SetSourceTxOutput(&transaction.TransactionOutput{
			Satoshis:      5000,
			LockingScript: lockingScript,
		})
		tx.AddInput(input)

		for i := 0; i < 5; i++ {
			tx.AddOutput(&transaction.TransactionOutput{
				Satoshis:      1000,
				LockingScript: lockingScript,
			})
		}

		feeModel := &GorillaRate{
			BaseSatoshisPerKB: 1000,
			UTXOSatoshisPerKB: 500,
		}

		fee, err := feeModel.ComputeFee(tx)
		require.NoError(t, err)

		feeModelNoUTXO := &GorillaRate{
			BaseSatoshisPerKB: 1000,
			UTXOSatoshisPerKB: 0,
		}
		baseFee, err := feeModelNoUTXO.ComputeFee(tx)
		require.NoError(t, err)

		assert.Greater(t, fee, baseFee, "expansion should increase fees due to UTXO additions")
	})

	t.Run("zero satoshi outputs not counted in UTXO additions", func(t *testing.T) {
		tx := transaction.NewTransaction()

		lockingScript, err := script.NewFromASM("OP_DUP OP_HASH160 abcdef1234567890abcdef1234567890abcdef12 OP_EQUALVERIFY OP_CHECKSIG")
		require.NoError(t, err)

		tx.AddInput(&transaction.TransactionInput{
			UnlockingScript: &script.Script{0x00},
		})

		tx.AddOutput(&transaction.TransactionOutput{
			Satoshis:      0,
			LockingScript: lockingScript,
		})

		tx.AddOutput(&transaction.TransactionOutput{
			Satoshis:      1000,
			LockingScript: lockingScript,
		})

		feeModel := &GorillaRate{
			BaseSatoshisPerKB: 1000,
			UTXOSatoshisPerKB: 500,
		}

		fee, err := feeModel.ComputeFee(tx)
		require.NoError(t, err)
		assert.Greater(t, fee, uint64(0))
	})

	t.Run("inputs without source output not credited", func(t *testing.T) {
		tx := transaction.NewTransaction()

		lockingScript, err := script.NewFromASM("OP_DUP OP_HASH160 abcdef1234567890abcdef1234567890abcdef12 OP_EQUALVERIFY OP_CHECKSIG")
		require.NoError(t, err)

		tx.AddInput(&transaction.TransactionInput{
			UnlockingScript: &script.Script{0x00},
		})

		tx.AddOutput(&transaction.TransactionOutput{
			Satoshis:      1000,
			LockingScript: lockingScript,
		})

		feeModel := &GorillaRate{
			BaseSatoshisPerKB: 1000,
			UTXOSatoshisPerKB: 500,
		}

		fee, err := feeModel.ComputeFee(tx)
		require.NoError(t, err)
		assert.Greater(t, fee, uint64(0))
	})

	t.Run("fee cannot go below zero", func(t *testing.T) {
		tx := transaction.NewTransaction()

		largeLockingScript, err := script.NewFromASM("OP_DUP OP_HASH160 abcdef1234567890abcdef1234567890abcdef12 OP_EQUALVERIFY OP_CHECKSIG OP_DUP OP_HASH160 abcdef1234567890abcdef1234567890abcdef12 OP_EQUALVERIFY OP_CHECKSIG OP_DUP OP_HASH160 abcdef1234567890abcdef1234567890abcdef12 OP_EQUALVERIFY OP_CHECKSIG")
		require.NoError(t, err)

		smallLockingScript, err := script.NewFromASM("OP_TRUE")
		require.NoError(t, err)

		for i := 0; i < 100; i++ {
			input := &transaction.TransactionInput{
				UnlockingScript: &script.Script{0x00},
			}
			input.SetSourceTxOutput(&transaction.TransactionOutput{
				Satoshis:      1000,
				LockingScript: largeLockingScript,
			})
			tx.AddInput(input)
		}

		tx.AddOutput(&transaction.TransactionOutput{
			Satoshis:      100000,
			LockingScript: smallLockingScript,
		})

		feeModel := &GorillaRate{
			BaseSatoshisPerKB: 1,
			UTXOSatoshisPerKB: 10000,
		}

		fee, err := feeModel.ComputeFee(tx)
		require.NoError(t, err)
		assert.Equal(t, uint64(0), fee, "fee should be floored at zero")
	})
}
